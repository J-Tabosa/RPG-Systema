from playwright.sync_api import sync_playwright
from pathlib import Path
import json
out=Path("qa-evidence");out.mkdir(exist_ok=True)
with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,args=["--no-sandbox"]);p=b.new_page(viewport={"width":393,"height":852},is_mobile=True,has_touch=True);p.set_default_timeout(12000);errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto("http://127.0.0.1:8765/pages/tracker-advanced.html");p.wait_for_function("!!window.AdvancedSpells && !!window.AdvancedMap")
  p.wait_for_timeout(300)
  info=p.evaluate("""async()=>{const spells=await RPGCatalogo.getMagias();return {n:spells.length,fields:spells.filter(s=>s.campo).length,spells:spells.filter(s=>['crescer-espinhos','escuridao','misseis-magicos','muralha-de-fogo'].includes(s.id)).map(s=>({id:s.id,flags:s.campo.flags}))}}""")
  assert info["n"]==info["fields"]==613,info
  assert {s["id"]:s["flags"] for s in info["spells"]}["misseis-magicos"]==[]
  assert set({s["id"]:s["flags"] for s in info["spells"]}["crescer-espinhos"])=={"difficult","damage"}
  print("PASS all catalog fields",info)
  p.evaluate("""()=>{for(const [name,type] of [['QA Mago','player'],['QA Ogro','monster']]){document.getElementById('newName').value=name;document.getElementById('newHpMax').value=30;selType(type);addCombatant();}const c=combatants[0];c.fichaId='qa-caster';localStorage.setItem('rpg_fichas_v1',JSON.stringify([{id:'qa-caster',name:'QA Mago',type:'player',spells:['crescer-espinhos','escuridao','misseis-magicos','muralha-de-fogo'].map((id,i)=>({catalogId:id,name:id,level:i===2?1:2}))}]));AdvancedMap.select(c.id);}""")
  assert p.locator("#movementRange path").count()==1
  old=p.locator("#movementRange path").get_attribute("d");p.locator("#battleMap").focus();p.keyboard.press("ArrowRight");assert p.locator("#movementRange path").get_attribute("d")!=old
  p.locator('[data-map-panel="terrain"]').click();p.locator("#brushCover").check();p.locator("#coverPaint").click()
  p.locator("#battleMap").scroll_into_view_if_needed();p.wait_for_timeout(300)
  xy=p.evaluate("""()=>{const c=AdvancedMap.center(2,2);const pt=new DOMPoint(c.x,c.y).matrixTransform(AdvancedMap.svg.getScreenCTM());return {x:pt.x,y:pt.y}}""")
  p.mouse.click(xy["x"],xy["y"]);assert p.locator("#terrainCount").inner_text().startswith("1 ");assert p.locator("#coverLayer path").count()==1
  p.locator('[data-map-panel="terrain"]').click()
  print("PASS combined brush and movement range")
  p.evaluate("AdvancedSpells.openPicker(combatants[0].id)")
  p.locator("#spellList button").filter(has_text="Crescer Espinhos").click()
  assert p.locator("#fieldDifficult").is_checked() and p.locator("#fieldDamage").is_checked()
  p.locator("#fieldRounds").fill("2");p.locator("#spellSetupStart").click()
  assert p.locator("#spellLayer [data-spell-range]").count()==1
  p.locator("#castConfirm").click();p.locator("#spellEffect").select_option("effect");p.locator("#spellApply").click()
  assert p.evaluate("AdvancedSpells.zones.length")==1 and p.locator("#zoneLayer path").count()>=2
  p.evaluate("nextTurn()");assert p.evaluate("AdvancedSpells.zones.length")==1
  p.evaluate("nextTurn()");assert p.evaluate("AdvancedSpells.zones.length")==0
  p.evaluate("AdvancedSpells.openPicker(combatants[0].id)")
  p.locator("#spellList button").filter(has_text="Mísseis Mágicos").click();assert not p.locator("#fieldDamage").is_checked();p.locator("#spellSetupStart").click();p.locator("#castConfirm").click();p.locator("#spellEffect").select_option("effect");p.locator("#spellApply").click();assert p.evaluate("AdvancedSpells.zones.length")==0
  print("PASS persistent spike growth duration + instant magic missile")
  assert not errors,errors
  p.screenshot(path=str(out/"areas.png"));b.close()
