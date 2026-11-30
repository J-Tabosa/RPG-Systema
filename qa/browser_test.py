"""QA visual: executa a V0.6 em localhost com armazenamento novo, sem editar o produto."""
import json, os, time, traceback, pathlib
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright
OUT=pathlib.Path("qa-evidence")
OUT.mkdir(exist_ok=True)
BASE="http://127.0.0.1:8765"
results=[]; errors=[]; active=""
def assets():
    for name,bg,fg in [("arannis","#263b58","#e5c783"),("ogro","#4c5b35","#bcb48d")]:
        im=Image.new("RGB",(256,256),bg);d=ImageDraw.Draw(im)
        d.ellipse((45,34,211,200),fill=fg,outline="#222222",width=5)
        d.polygon([(42,230),(85,164),(171,164),(214,230)],fill="#38303c")
        d.ellipse((83,98,109,117),fill="#1d2627");d.ellipse((147,98,173,117),fill="#1d2627")
        d.line((105,146,151,146),fill="#333333",width=5)
        if name=="arannis":d.polygon([(32,75),(128,8),(224,75)],fill="#76518e")
        else:
            d.polygon([(50,88),(15,43),(78,65)],fill=fg);d.polygon([(206,88),(241,43),(178,65)],fill=fg)
        im.save(OUT/(name+".png"))
    im=Image.new("RGB",(1200,900),"#657650");d=ImageDraw.Draw(im)
    d.rectangle((35,35,1165,865),outline="#343d30",width=18)
    d.rectangle((420,85,1050,360),fill="#a69c82",outline="#494940",width=10)
    d.rectangle((490,125,980,318),fill="#bdb095")
    d.rectangle((650,360,755,845),fill="#a39870")
    d.ellipse((110,470,390,795),fill="#536d80",outline="#344b5b",width=8)
    for x,y in [(80,80),(170,155),(280,75),(100,350),(1080,500),(1040,760),(840,735),(405,420),(270,365)]:
        d.ellipse((x-30,y-30,x+30,y+30),fill="#314e35",outline="#203424",width=4)
    im.save(OUT/"mapa.png")
assets()
def stored(key):return page.evaluate("(key)=>JSON.parse(localStorage.getItem(key)||'[]')",key)
def find(key,name):return next((x for x in stored(key) if x.get("name",x.get("nome"))==name),None)
def go(path):
    page.goto(BASE+"/"+path,wait_until="domcontentloaded");page.wait_for_timeout(650)
def check(x,msg): 
    if not x:raise AssertionError(msg)
def fill(id,value):page.locator("#"+id).fill(str(value))
def sel(id,value):page.locator("#"+id).select_option(value)
def ev(s,arg=None):return page.evaluate(s,arg) if arg is not None else page.evaluate(s)
def wait_expr(s):page.wait_for_function(s,timeout=7000)
def shot(name):page.screenshot(path=str(OUT/(name+".png")),full_page=False,animations="disabled",timeout=12000)
def step(name,fn):
    global active
    active=name
    try:
        detail=fn() or "OK";shot(name);results.append({"test":name,"status":"PASS","evidence":detail,"image":name+".png"})
    except Exception as e:
        try:shot(name+"-falha")
        except Exception:pass
        results.append({"test":name,"status":"FAIL","evidence":str(e)[:1300],"image":name+"-falha.png"});traceback.print_exc()
    finally:
        (OUT/"resultados.json").write_text(json.dumps({"results":results,"page_errors":errors},ensure_ascii=False,indent=2))
        print(json.dumps(results[-1],ensure_ascii=False),flush=True)
def player():
    go("pages/ficha.html");ev("openPresetModalForNew()");page.locator('[onclick="confirmPresetModal()"]').click()
    page.locator(".char-name-header").wait_for();page.locator(".char-name-header").fill("QA Arannis");page.locator(".char-name-header").press("Tab")
    ev("""() => {setField('class','Mago');setField('level',5);upd(f=>{f.combat.find(x=>x.id==='hpmax').val=35;f.combat.find(x=>x.id==='hpcur').val=35;f.combat.find(x=>x.id==='vel').val=9;});renderEditor()}""")
    wait_expr("document.querySelector('.char-name-header')?.value==='QA Arannis'")
    page.locator("#avatarFileInput").set_input_files(str(OUT/"arannis.png"))
    page.locator("#editorAvatarPreview img").wait_for(timeout=9000)
    check(find("rpg_fichas_v1","QA Arannis"),"ficha não persistida")
    return "Ficha criada e retrato carregado no IndexedDB."
def spell():
    go("pages/magias.html");wait_expr("typeof MAGIAS!=='undefined' && MAGIAS.length>=613")
    ev("abrirEditorMagia()");fill("spEdNome","QA Pulso Arcano");sel("spEdNivel","1")
    sel("spEdRangeTipo","distancia");fill("spEdRangeDist","18");sel("spEdRangeUnit","m")
    sel("spEdAreaForma","esfera");sel("spEdAreaOrigem","ponto");fill("spEdRaio","3")
    fill("spEdDescricao","Pulso de teste.");fill("spEdDescricaoCompleta","Cada criatura na área realiza salvaguarda de Destreza. Sofre 2d6 de dano de energia se falhar ou metade se passar.")
    fill("spEdDano","2d6");fill("spEdTipoDano","energia");page.locator('[onclick="salvarMagiaEditor()"]').click()
    wait_expr("JSON.parse(localStorage.getItem('rpg_catalog_spells_custom_v1')||'[]').some(x=>x.nome==='QA Pulso Arcano')")
    s=find("rpg_catalog_spells_custom_v1","QA Pulso Arcano");check(s["alcance"]["distancia"]==18 and s["area"]["raio"]==3,"geometria divergente")
    fill("spellSearch","QA Pulso Arcano");page.wait_for_timeout(500)
    return "Magia personalizada salva: 18m, esfera 3m."
def item():
    go("pages/itens.html");wait_expr("typeof ITENS!=='undefined' && ITENS.length>0")
    ev("abrirEditorItem()");fill("edNome","QA Cajado");sel("edCategoria","arma")
    fill("edPeso","2");fill("edCusto","10 PO");fill("edDescricao","Cajado de teste para Arannis.")
    page.locator('[onclick="salvarItemEditor()"]').click()
    wait_expr("JSON.parse(localStorage.getItem('rpg_catalog_items_custom_v1')||'[]').some(x=>x.nome==='QA Cajado')")
    fill("itemSearch","QA Cajado");page.wait_for_timeout(400)
    return "Item personalizado salvo no catálogo."
def equip():
    f=find("rpg_fichas_v1","QA Arannis");check(f,"ficha ausente")
    go("pages/ficha.html?id="+f["id"]);page.locator(".char-name-header").wait_for()
    # Use actual import picker actions, not direct LocalStorage seeding.
    page.locator('[data-import-spell]').click()
    fill("catalogPickerSearch","QA Pulso Arcano");page.wait_for_timeout(400)
    page.locator("#catalogPickerList button").filter(has_text="Importar").first.click()
    wait_expr("JSON.parse(localStorage.getItem('rpg_fichas_v1')).find(f=>f.name==='QA Arannis').spells.some(s=>s.name==='QA Pulso Arcano')")
    # The picker may stay open; close through the registered UI.
    ev("() => { const e=document.getElementById('catalogPickerModal');if(e)e.style.display='none'; }")
    page.keyboard.press("Escape")
    # Actual import function for items if picker remains open: use registered catalog action.
    it=find("rpg_catalog_items_custom_v1","QA Cajado");check(it,"item ausente")
    ev("() => { if(typeof abrirImportadorCatalogo==='function')return abrirImportadorCatalogo('item'); }")
    page.wait_for_timeout(500)
    ev("(id)=>importarRegistroCatalogo('item',id)",it["id"])
    wait_expr("JSON.parse(localStorage.getItem('rpg_fichas_v1')).find(f=>f.name==='QA Arannis').equipment.some(s=>s.name==='QA Cajado')")
    go("pages/ficha.html?id="+f["id"]);page.locator(".char-name-header").wait_for()
    page.locator(".spell-item-name").filter(has_text="QA Pulso Arcano").scroll_into_view_if_needed()
    page.screenshot(path=str(OUT/"04-ficha-inteira.png"),full_page=True,animations="disabled")
    return "Magia e cajado importados na ficha. Inventário verificado."
def inspect():
    f=find("rpg_fichas_v1","QA Arannis");check(f,"ficha ausente")
    go("pages/ficha.html?id="+f["id"]);page.locator(".char-name-header").wait_for()
    i=next((i for i,s in enumerate(f["spells"]) if s["name"]=="QA Pulso Arcano"),None);check(i is not None,"magia não importada")
    ev("(i)=>inspectSpell(i)",i);page.locator("#spellInspectModal").wait_for()
    wait_expr("document.getElementById('spellInspectBody').textContent.includes('salvaguarda de Destreza')")
    return page.locator("#spellInspectBody").inner_text()
def monster_upload_regression():
    go("pages/monstros.html");ev("abrirCriadorNovo()");page.locator("#mFormName").wait_for()
    fill("mFormName","QA Ogro");sel("mFormSize","Grande");fill("mFormRace","Gigante")
    fill("mFormHP","50");fill("mFormCA","12");fill("mFormVel","12m, voo 24m")
    page.locator("#mAvatarFileInput").set_input_files(str(OUT/"ogro.png"));page.wait_for_timeout(800)
    fields={i:page.locator("#"+i).input_value() for i in ["mFormName","mFormSize","mFormHP","mFormVel"]}
    check(fields["mFormName"]=="QA Ogro" and fields["mFormSize"]=="Grande" and fields["mFormHP"]=="50" and fields["mFormVel"]=="12m, voo 24m","Produto: upload do avatar apagou o rascunho: "+str(fields))
    return str(fields)
def monster():
    # Keep the avatar already uploaded by the previous regression test. Re-enter the draft fields.
    if not page.locator("#mFormName").count():
        go("pages/monstros.html");ev("abrirCriadorNovo()");page.locator("#mFormName").wait_for()
        page.locator("#mAvatarFileInput").set_input_files(str(OUT/"ogro.png"));page.wait_for_timeout(800)
    fill("mFormName","QA Ogro");sel("mFormSize","Grande");fill("mFormRace","Gigante")
    fill("mFormHP","50");fill("mFormCA","12");fill("mFormVel","12m, voo 24m")
    ev("abrirModalAcao()");fill("actionName","Clava");fill("actionDesc","Ataque de teste.");sel("actionType","action");ev("salvarAcaoCustomizada()")
    page.locator('[onclick="salvarCriatura(false)"]').click()
    wait_expr("JSON.parse(localStorage.getItem('rpg_fichas_v1')||'[]').some(f=>f.name==='QA Ogro')")
    m=find("rpg_fichas_v1","QA Ogro");check(m["tamanho"]=="Grande","tamanho não salvo")
    page.wait_for_timeout(800)
    return "Monstro Grande, 50 HP, 12m de caminhada, ação Clava."
def import_combat(advanced=True):
    go("pages/tracker-advanced.html" if advanced else "pages/tracker.html")
    f=find("rpg_fichas_v1","QA Arannis");m=find("rpg_fichas_v1","QA Ogro");check(f and m,"dependências: ficha e monstro")
    ev("([p,m])=>{importFicha(p,'player');importFicha(m,'monster');}",[f["id"],m["id"]])
    wait_expr("combatants.length===2")
    page.wait_for_timeout(1000)
    if advanced:
        check(ev("combatants.find(c=>c.type==='monster').advancedSpeed===12"),"deslocamento monstro")
        check(ev("combatants.find(c=>c.type==='monster').advancedSize===2"),"tamanho monstro")
        check(ev("AdvancedMap.footprint(combatants.find(c=>c.type==='monster').id).length===4"),"4 células")
    check(page.locator("#combatantList .c-card").count()==2,"cards")
    check(page.locator("#combatantList .c-avatar img").count()==2,"retratos dos combatentes não carregaram")
    if advanced:check(page.locator("#mapTokens image").count()==2,"retratos SVG não carregaram")
    return "Dois combatentes importados; ficha, HP, iniciativa e retratos. Ogro com 12m e 4 células (avançado)."
def map_upload():
    page.locator("#mapFile").set_input_files(str(OUT/"mapa.png"))
    wait_expr("document.getElementById('mapImage').getAttribute('href')?.startsWith('blob:')")
    page.locator("#mapFit").click();page.wait_for_timeout(200)
    return "PNG carregado no SVG e enquadrado."
def cell_xy(col,row):
    return ev("([col,row])=>{const c=AdvancedMap.center(col,row),p=AdvancedMap.svg.createSVGPoint();p.x=c.x;p.y=c.y;const q=p.matrixTransform(AdvancedMap.svg.getScreenCTM());return [q.x,q.y]}",[col,row])
def move_drag():
    ev("setTurn(combatants.find(c=>c.type==='player').id)")
    p=ev("()=>{const id=combatants.find(c=>c.type==='player').id;return {id,p:AdvancedMap.positions.get(id),before:AdvancedCombat.remaining(id)}}")
    page.locator("#battleMap").scroll_into_view_if_needed()
    a=cell_xy(p["p"]["col"],p["p"]["row"]);b=cell_xy(p["p"]["col"],p["p"]["row"]+2);c=cell_xy(p["p"]["col"]+2,p["p"]["row"]+2)
    page.mouse.move(*a);page.mouse.down();page.mouse.move(*b,steps=12);page.mouse.move(*c,steps=12);page.mouse.up()
    after=ev("(id)=>({p:AdvancedMap.positions.get(id),left:AdvancedCombat.remaining(id)})",p["id"])
    check(after["left"]==p["before"]-6,"trajeto deveria gastar 6m: "+str(after))
    return str({"before":p,"after":after})
def terrain():
    page.locator("#terrainPaint").click();a=cell_xy(4,4);b=cell_xy(8,4)
    page.mouse.move(*a);page.mouse.down();page.mouse.move(*b,steps=12);page.mouse.up()
    check("5" in page.locator("#terrainCount").inner_text(),"pintura 5 células: "+page.locator("#terrainCount").inner_text())
    page.locator("#terrainPaint").click()
    return page.locator("#terrainCount").inner_text()
def monster_move():
    ev("setTurn(combatants.find(c=>c.type==='monster').id)")
    m=ev("()=>{const id=combatants.find(c=>c.type==='monster').id;return {id,p:AdvancedMap.positions.get(id),before:AdvancedCombat.remaining(id)}}")
    xy=ev("(id)=>{const c=AdvancedMap.tokenCenter(id),p=AdvancedMap.svg.createSVGPoint();p.x=c.x;p.y=c.y;const q=p.matrixTransform(AdvancedMap.svg.getScreenCTM());return [q.x,q.y]}",m["id"])
    aa=cell_xy(m["p"]["col"],m["p"]["row"]);bb=cell_xy(m["p"]["col"]+2,m["p"]["row"])
    page.mouse.move(*xy);page.mouse.down();page.mouse.move(xy[0]+bb[0]-aa[0],xy[1]+bb[1]-aa[1],steps=15);page.mouse.up()
    after=ev("(id)=>({p:AdvancedMap.positions.get(id),left:AdvancedCombat.remaining(id)})",m["id"])
    check(after["left"]==m["before"]-3,"monstro deveria gastar 3m: "+str(after))
    return str({"before":m,"after":after})
def cast():
    ev("setTurn(combatants.find(c=>c.type==='player').id)")
    page.locator("#combatantList .c-card").filter(has_text="QA Arannis").locator(".spell-button").click()
    page.locator("#spellList button").filter(has_text="QA Pulso Arcano").click(timeout=8000)
    check(page.locator("#castRange").input_value()=="18","alcance")
    check(page.locator("#castRadius").input_value()=="3","raio")
    page.locator("#spellSetupStart").click()
    m=ev("AdvancedMap.positions.get(combatants.find(c=>c.type==='monster').id)")
    xy=cell_xy(m["col"],m["row"]);page.mouse.move(*xy,steps=10)
    check(page.locator("#castConfirm").is_enabled(),"mira não válida")
    shot("09a-mira-da-magia")
    page.locator("#castConfirm").click();target=page.locator(".spell-target").filter(has_text="QA Ogro");check(target.count()==1,"monstro não atingido")
    sel("spellEffect","damage");target.locator('input[type=checkbox]').check();target.locator('input[type=number]').fill("8")
    shot("09b-resolucao")
    # Deseleciona outros alvos para ter um teste determinístico.
    for line in page.locator(".spell-target").all():
        if "QA Ogro" not in line.inner_text():line.locator('input[type=checkbox]').uncheck()
    page.locator("#spellApply").click()
    check(ev("combatants.find(c=>c.type==='monster').hpCur===42"),"HP não reduziu a 42")
    return "Conjuração do glossário aplicada: 50 → 42 HP no ogro."
def report():
    page.locator("#finishCombat").click();page.locator("#reportModal").wait_for()
    t=page.locator("#reportModal").inner_text();check("QA Arannis" in t and "QA Ogro" in t,"relatório sem combatentes")
    return t[:700]
def cover():
    if page.locator("#reportModal").is_visible():page.locator("#reportClose").click()
    page.locator("#coverPaint").click();sel("coverType","100");a=cell_xy(5,5);b=cell_xy(5,7)
    page.mouse.move(*a);page.mouse.down();page.mouse.move(*b,steps=12);page.mouse.up()
    check(page.locator("#coverLayer path").count()==3,"pintura cobertura")
    page.locator("#coverPaint").click()
    return "Três células de cobertura total pintadas."
def grid_tests():
    if page.locator("#reportModal").is_visible():page.locator("#reportClose").click()
    sel("gridType","hex");page.locator("#mapFit").click()
    check(ev("AdvancedMap.settings.type==='hex'"),"grid hex não ativo")
    check(ev("AdvancedMap.footprint(combatants.find(c=>c.type==='monster').id).length===4"),"ocupação hex incorreta")
    shot("15a-hexagonal")
    sel("gridType","square");page.locator("#mapFit").click()
    return "Hexagonal e quadrado; ogro ocupa quatro células."
def generator():
    go("pages/gerador.html");wait_expr("typeof DB!=='undefined' && DB!==null");ev("gerarAleatorio()");page.locator("#npcSheet").wait_for()
    shot("17a-npc-gerado")
    ev("selFolder('npc')");ev("document.getElementById('saveName').value='QA NPC';confirmarSalvar()")
    check(find("rpg_fichas_v1","QA NPC"),"NPC não salvo")
    return "Gerador: NPC criado e salvo."
def campaign():
    go("pages/campanha.html");ev("abrirModalNovaCampanha()");fill("cNome","QA Expedição");fill("cDesc","Campanha fictícia.")
    cb=page.locator(".chk-part").first
    if cb.count():cb.check()
    ev("salvarCampanha()");wait_expr("campanhas.some(c=>c.nome==='QA Expedição')")
    ev("abrirCampanha(campanhas.find(c=>c.nome==='QA Expedição').id)");page.wait_for_timeout(500)
    return "Campanha criada e aberta com participante."
def content_preset():
    go("pages/conteudo.html");wait_expr("typeof DB!=='undefined' && DB!==null");ev("abrirModalPreset()");fill("presetInputName","QA Preset");ev("salvarPreset()")
    wait_expr("presets.some(p=>p.nome==='QA Preset'||p.name==='QA Preset')")
    return "Preset personalizado criado e persistido."
def smoke(path):
    before=len(errors);go(path);check(len(errors)==before,"erro JS: "+str(errors[before:]))
    return page.title()
def monster_loadout():
    m=find("rpg_fichas_v1","QA Ogro");check(m,"monstro não salvo")
    ev("(id)=>editarMonstro(id)",m["id"]);page.locator("#monsterLoadoutEditor").wait_for()
    ev("MonsterLoadout.open('item')");page.locator("#monsterCatalogModal").wait_for()
    fill("monsterCatalogSearch","QA Cajado")
    page.locator("#monsterCatalogList .monster-loadout-row").filter(has_text="QA Cajado").locator("button").click()
    ev("document.getElementById('monsterCatalogModal').close()")
    ev("MonsterLoadout.open('spell')");fill("monsterCatalogSearch","QA Pulso Arcano")
    page.locator("#monsterCatalogList .monster-loadout-row").filter(has_text="QA Pulso Arcano").locator("button").click()
    ev("document.getElementById('monsterCatalogModal').close()")
    page.locator("#monsterLoadoutEditor").locator("button").filter(has_text="Inspecionar").click()
    wait_expr("document.getElementById('monsterInspectBody').textContent.includes('salvaguarda de Destreza')")
    ev("document.getElementById('monsterInspectModal').close()")
    page.locator("#monsterLoadoutEditor input[type=number]").fill("2")
    page.locator("#monsterLoadoutEditor input[type=number]").press("Tab")
    page.locator("#monsterLoadoutEditor input[type=checkbox]").uncheck()
    # Alterar arte e avatar de criatura existente sem perder o inventário, grimório e rascunho.
    fill("mFormHP","55");page.locator("#mFullBodyFileInput").set_input_files(str(OUT/"arannis.png"))
    page.locator("#monsterBodyPreview img").wait_for()
    page.locator("#mAvatarFileInput").set_input_files(str(OUT/"ogro.png"));page.wait_for_timeout(500)
    check(page.locator("#mFormHP").input_value()=="55","arte apagou HP")
    check(ev("equipamentosTemporarios.length===1&&magiasTemporarias.length===1"),"arte apagou loadout")
    page.locator("#monsterBodyRemove").click();page.wait_for_timeout(400)
    check(page.locator("#mFormHP").input_value()=="55","remoção apagou HP")
    page.locator('[onclick="salvarCriatura(false)"]').click()
    wait_expr("JSON.parse(localStorage.getItem('rpg_fichas_v1')).find(f=>f.name==='QA Ogro').equipment.some(e=>e.name==='QA Cajado'&&e.qty===2&&e.equipped===false)")
    m=find("rpg_fichas_v1","QA Ogro");check(len(m["spells"])==1 and m["spells"][0]["catalogId"],"grimório não persistido")
    check(len(m["habilidades"])==1 and m["habilidades"][0]["name"]=="Clava","habilidade original perdida")
    go("pages/monstros.html?id="+m["id"]);wait_expr("document.getElementById('bestiaryMain').textContent.includes('QA Pulso Arcano')")
    return "Inventário, quantidade 2, estado guardado, magia, descrição e ação Clava persistiram após editar e alterar/remover imagens."
def npc_caster():
    go("pages/gerador.html");wait_expr("typeof DB!=='undefined' && DB!==null")
    ev("""() => _montarNPC(DB.racas[0],DB.classes.find(x=>x.nome==='Mago'),DB.profissoes[0],DB.personalidades[0],DB.estilos.find(x=>x.id==='arcano'),5,'Neutro')""")
    wait_expr("currentNPC.spells.length>0&&!currentNPC.spellsLoading")
    first=ev("currentNPC.spells.map(s=>s.catalogId)")
    check(len(first)==len(set(first)),"magias duplicadas")
    check(ev("currentNPC.spells.every(s=>s.level<=3&&s.structured.classes.includes('Mago'))"),"magias fora de classe ou nível")
    page.locator("button").filter(has_text="Sortear magias novamente").click();wait_expr("!currentNPC.spellsLoading")
    second=ev("currentNPC.spells.map(s=>s.catalogId)")
    check(first!=second,"sorteio repetiu tudo")
    ev("abrirSalvar()");fill("saveName","QA Conjurador");ev("selFolder('monster');confirmarSalvar()")
    m=find("rpg_fichas_v1","QA Conjurador");check(m and m["folder"]=="base" and len(m["spells"])==len(second),"gerador não persistiu")
    go("pages/monstros.html?id="+m["id"]);wait_expr("document.getElementById('bestiaryMain').textContent.includes('Magias conhecidas')")
    return "Mago 5: "+str(len(second))+" magias/truques, todas da classe e nível permitido; sorteio novamente e salvamento no bestiário."
def noncaster():
    go("pages/gerador.html");wait_expr("typeof DB!=='undefined' && DB!==null")
    ev("""() => _montarNPC(DB.racas[0],DB.classes.find(x=>x.nome==='Guerreiro'),DB.profissoes[0],DB.personalidades[0],DB.estilos.find(x=>x.id==='dps'),5,'Neutro')""")
    page.wait_for_timeout(400);check(ev("currentNPC.spells.length===0"),"guerreiro recebeu magias")
    return "Guerreiro não recebe grimório automaticamente."
with sync_playwright() as pw:
    browser=pw.chromium.launch(headless=True,args=["--no-sandbox"])
    ctx=browser.new_context(viewport={"width":1600,"height":1000},device_scale_factor=1)
    page=ctx.new_page();page.set_default_timeout(7000)
    page.on("pageerror",lambda e:errors.append({"step":active,"error":str(e)}))
    page.on("dialog",lambda d:d.accept())
    for name,fn in [("01-ficha",player),("02-magia",spell),("03-item",item),("04-upload-monstro",monster_upload_regression),("05-monstro",monster),("06-loadout",monster_loadout),("07-npc-conjurador",npc_caster),("08-npc-nao-conjurador",noncaster)]:
        step(name,fn)
    browser.close()
(OUT/"resultados.json").write_text(json.dumps({"results":results,"page_errors":errors},ensure_ascii=False,indent=2))
print("QA_FINAL",json.dumps({"results":results,"page_errors":errors},ensure_ascii=False),flush=True)
if any(x["status"]!="PASS" for x in results) or errors:raise SystemExit(1)
