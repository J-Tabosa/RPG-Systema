from playwright.sync_api import sync_playwright
from pathlib import Path
import base64,struct,zlib
out=Path("qa-evidence");out.mkdir(exist_ok=True)
def chunk(t,d):return struct.pack(">I",len(d))+t+d+struct.pack(">I",zlib.crc32(t+d)&0xffffffff)
w,h=480,288
png=b"\x89PNG\r\n\x1a\n"+chunk(b"IHDR",struct.pack(">IIBBBBB",w,h,8,2,0,0,0))+chunk(b"IDAT",zlib.compress((b"\0"+bytes([100,120,140])*w)*h))+chunk(b"IEND",b"")
(out/"test.png").write_bytes(png)
with sync_playwright() as pw:
  b=pw.chromium.launch(headless=True,args=["--no-sandbox"]);p=b.new_page(viewport={"width":393,"height":852},is_mobile=True,has_touch=True);p.set_default_timeout(8000);errors=[];p.on("pageerror",lambda e:errors.append(str(e)))
  p.goto("http://127.0.0.1:8765/pages/tracker-advanced.html");p.wait_for_function("!!window.AdvancedSpells && !!window.AdvancedMap")
  p.wait_for_timeout(300)
  p.locator('[data-map-panel="terrain"]').click();p.locator("#terrainPaint").click();assert p.evaluate("AdvancedMap.tool")=="paint"
  p.locator('[data-map-panel="grid"]').click();assert p.evaluate("AdvancedMap.tool")=="move"
  p.locator('[data-map-panel="grid"]').click()
  p.locator('[data-map-panel="cover"]').click();p.locator("#coverPaint").click();p.locator('[data-map-panel="image"]').click();assert p.locator("#coverPaint").get_attribute("aria-pressed")=="false"
  p.locator("#mapFile").set_input_files(str(out/"test.png"));p.wait_for_function("AdvancedMap.settings.cols===10&&AdvancedMap.settings.rows===6");p.locator('[data-map-panel="image"]').click()
  print("PASS tool exclusivity + PNG grid 10x6")
  p.evaluate("""()=>{for(const [name,type] of [['QA Herói','player'],['QA Ogro','monster'],['QA Goblin','monster']]){document.getElementById('newName').value=name;document.getElementById('newHpMax').value=30;selType(type);addCombatant();}}""")
  assert p.evaluate("[...AdvancedMap.positions.values()].every(x=>x.col>=3&&x.col<=6&&x.row>=1&&x.row<=4)")
  assert p.evaluate("new Set([...AdvancedMap.positions.values()].map(p=>p.col+','+p.row)).size") == 3
  p.evaluate("setTurn(combatants[0].id)")
  for i in range(3):
    p.evaluate("(i)=>AdvancedMap.select(combatants[i].id)",i)
    p.locator("#battleMap").focus()
    # Move six cells in alternating directions (9 m) without advancing initiative.
    for j in range(6):p.keyboard.press("ArrowRight" if j%2==0 else "ArrowLeft")
  assert p.evaluate("combatants.every(c=>AdvancedCombat.remaining(c.id)===0)")
  assert p.evaluate("round") == 1
  assert p.evaluate("!!AdvancedCombat.canMove(combatants[1].id,1.5)")
  p.evaluate("nextTurn()")
  assert p.evaluate("round===2&&combatants.every(c=>AdvancedCombat.remaining(c.id)===9)")
  print("PASS all combatants move 9m in same round and reset together")
  p.evaluate("""()=>{localStorage.setItem('rpg_fichas_v1',JSON.stringify([{id:'qa1',name:'Dragão Azul',type:'monster',folder:'base'},{id:'qa2',name:'Dragão Verde',type:'monster',folder:'multiverso_mordenkainen'},{id:'qa3',name:'Ogro Cinzento',type:'monster',folder:'manual_monstros_expanded'}]));openImportModal();showMonstersFolders();}""")
  assert p.locator(".quick-folder").count()==3
  p.locator("#quickImportSearch").fill("dragao");assert p.locator(".quick-import-row").count()==2
  p.locator('[aria-label="Adicionar Dragão Verde"]').click();assert p.locator("#quickImportSearch").input_value()=="dragao"
  p.screenshot(path=str(out/"selector.png"))
  p.evaluate("closeModal('importModal')")
  card=p.locator(".c-card").filter(has_text="QA Ogro")
  card.locator("button").filter(has_text="Ataque").click();p.locator("#quickCombatCancel").click()
  card.locator("button").filter(has_text="Efeito").click();p.locator('#quickEffectsList input[value="Sangramento"]').check();p.screenshot(path=str(out/"effects.png"));p.locator("#quickEffectsForm button[type=submit]").click()
  assert card.locator(".quick-effect-icon").count()==1
  p.evaluate("AdvancedCombat.recordAction(combatants[1].id,combatants[0].id,5,false)")
  p.locator("#finishCombat").click();assert p.locator("#reportRankings").inner_text().lower().count("monstros")==3
  print("PASS search, attack label, effects, monster rankings")
  assert not errors,errors
  b.close()
