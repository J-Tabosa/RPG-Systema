from playwright.sync_api import sync_playwright
from pathlib import Path
import json
out=Path("qa-evidence");out.mkdir(exist_ok=True)
with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True,args=["--no-sandbox"])
  ctx=browser.new_context(viewport={"width":393,"height":852},device_scale_factor=2,is_mobile=True,has_touch=True)
  p=ctx.new_page();p.set_default_timeout(8000);errors=[]
  p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto("http://127.0.0.1:8765/pages/tracker-advanced.html");p.wait_for_function("!!window.AdvancedSpells && !!window.AdvancedMap")
  p.wait_for_timeout(400)
  assert p.locator(".map-config-panel:visible").count()==0
  for key in ["grid","terrain","image","cover","move"]:
    b=p.locator('[data-map-panel="'+key+'"]');b.click();assert p.locator(".map-config-panel:visible").count()==1
    b.click();assert p.locator(".map-config-panel:visible").count()==0
  print("PASS tabs")
  p.evaluate("""()=>{for(const [name,type] of [['QA Mago','player'],['QA Ogro','monster']]){document.getElementById('newName').value=name;document.getElementById('newHpMax').value=30;selType(type);addCombatant();}}""")
  card=p.locator(".c-card").filter(has_text="QA Ogro")
  assert card.locator(".hp-actions button").count()==4 and card.locator(".conditions").count()==0
  card.locator("button").filter(has_text="Dano").click();p.locator("#quickAmount").fill("7");p.locator("#quickCombatApply").click()
  assert p.evaluate("combatants.find(c=>c.name==='QA Ogro').hpCur")==23
  card.locator("button").filter(has_text="Cura").click();p.locator("#quickAmount").fill("3");p.locator("#quickCombatApply").click()
  assert p.evaluate("combatants.find(c=>c.name==='QA Ogro').hpCur")==26
  card.locator("button").filter(has_text="Escudo").click();p.locator("#quickAmount").fill("5");p.locator("#quickCombatApply").click()
  assert p.evaluate("combatants.find(c=>c.name==='QA Ogro').hpTemp")==5
  card.locator("button").filter(has_text="Efeito").click();p.locator('#quickEffectsList input[value="Sangramento"]').check();p.locator('#quickEffectsList input[value="Envenenado"]').check();p.locator("#quickEffectsForm button[type=submit]").click()
  assert card.locator(".quick-effect-icon").count()==2
  card.locator(".quick-effect-icon").first.click();p.locator('#quickEffectsList input[value="Sangramento"]').uncheck();p.locator("#quickEffectsForm button[type=submit]").click()
  assert card.locator(".quick-effect-icon").count()==1
  p.screenshot(path=str(out/"cards.png"))
  print("PASS damage/heal/shield/effects")
  card.locator("button").filter(has_text="Dano").click();p.locator('[data-quick-mode="spell"]').click();p.locator("#quickCombatApply").click()
  assert p.locator("#spellPicker").is_visible()
  p.locator("#spellPickerClose").click()
  print("PASS spell flow")
  p.locator('[data-map-panel="terrain"]').click();p.locator("#terrainPaint").click();p.locator('[data-map-panel="terrain"]').click()
  p.locator("#battleMap").scroll_into_view_if_needed();p.wait_for_timeout(300)
  box=p.locator("#battleMap").bounding_box();x=box["x"]+box["width"]/2;y=box["y"]+box["height"]/2
  assert 0<x<393 and 0<y<852,box
  before=p.evaluate("({zoom:AdvancedMap.settings.zoom,terrain:document.getElementById('terrainCount').textContent,positions:[...AdvancedMap.positions]})")
  cd=ctx.new_cdp_session(p)
  def touch(kind,pts):cd.send("Input.dispatchTouchEvent",{"type":kind,"touchPoints":[{"x":xx,"y":yy,"id":i} for i,(xx,yy) in enumerate(pts)]})
  touch("touchStart",[(x-30,y),(x+30,y)])
  touch("touchMove",[(x-80,y),(x+80,y)])
  touch("touchEnd",[])
  p.wait_for_timeout(300)
  after=p.evaluate("({zoom:AdvancedMap.settings.zoom,terrain:document.getElementById('terrainCount').textContent,positions:[...AdvancedMap.positions]})")
  assert after["zoom"]>before["zoom"]*1.5,(before,after)
  assert after["terrain"]==before["terrain"] and after["positions"]==before["positions"],(before,after)
  p.screenshot(path=str(out/"mapa.png"))
  print("PASS pinch",before["zoom"],after["zoom"])
  assert not errors,errors
  browser.close()
