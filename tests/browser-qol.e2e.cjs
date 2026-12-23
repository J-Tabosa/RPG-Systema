const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port,browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block',acceptDownloads:true}),page=await ctx.newPage(),errors=[],native=[];page.on('pageerror',e=>{errors.push(page.url()+' '+e.stack);console.error('Page error:',page.url(),e.stack);});await ctx.addInitScript(()=>window.addEventListener('rpg-storage-loaded',()=>{window.__rpgReady=true;},{once:true}));page.on('dialog',async d=>{native.push(d.type());await d.accept();});await ctx.route('**/*',route=>route.request().url().startsWith(url)||route.request().url().startsWith('data:')?route.continue():route.abort());
 const open=async p=>{await page.goto(url+'/'+p,{waitUntil:'domcontentloaded'});if(await page.locator('script[src*="rpg-storage-boot"]').count())await page.waitForFunction(()=>window.__rpgReady===true);};
 await open('index.html');await page.evaluate(()=>{const monster={id:'m',name:'Lobo',type:'monster',folder:'base',level:'1/4',attrs:[],combat:[{id:'hpmax',val:10},{id:'hpcur',val:10},{id:'ca',val:12}],skills:[],habilidades:[],equipment:[],spells:[]},player={...monster,id:'p',name:'Herói',type:'player',folder:'player',level:4,moedas:{ouro:20},equipment:[{name:'Poção',qty:3,cat:'consumivel',weight:1,desc:''}]};localStorage.setItem('rpg_fichas_v1',JSON.stringify([
   monster,player,{...monster,id:'helm_sheet',name:'Helm (ficha)',type:'neutral',level:8,attrs:[{id:'for',val:18}],combat:[{id:'hpmax',val:42},{id:'ca',val:17},{id:'init',val:3},{id:'vel',val:12}]},
   {...monster,id:'aranha',name:'Aranha das ruínas',folder:'ruinas',level:10},
   {...monster,id:'espectro',name:'Espectro da torre abandonada das ruínas',folder:'ruinas',level:2,variantOf:'m'},
   ...Array.from({length:115},(_,i)=>({...monster,id:'z'+i,name:'Zumbi das ruínas '+(i+1),folder:'ruinas'})),
   {...monster,id:'manual',name:'Criatura do Manual',folder:'manual_monstros_expanded'}
 ]));localStorage.setItem('rpg_monstros_pastas',JSON.stringify([{id:'ruinas',nome:'Criaturas das ruínas'}]));localStorage.setItem('rpg_campanhas_v1',JSON.stringify([{id:'c',nome:'Teste QoL',descricao:'',participantes:['p'],sessoes:[{id:'s1',titulo:'Capítulo 1',subtitulo:'',texto:'<p>Original <span data-rpg-ref="npc:n">Sephiro</span></p>',monstrosVinculados:['m'],cenarios:[{id:'scene_qol',nome:'Ensaio de cenário'}]},{id:'s2',titulo:'Capítulo 2',subtitulo:'',texto:'<p>Segunda sessão</p>',monstrosVinculados:[],cenarios:[]}],worldbook:{npcs:[{id:'n',nome:'Sephiro',tipo:'NPC',local:'Distrito Comercial — Praça dos Mil Mercadores',profissao:'Vendedor',loja:{ativa:true,itens:[{nome:'Poção',preco:'10 PO',quantidade:'3',descricao:'',cat:'consumivel',weight:1},{nome:'Bolsa de Conservação',preco:'1000',quantidade:'1',descricao:'Espaço extradimensional; consulte as regras da bolsa.',cat:'item',weight:1}]}},{id:'n2',nome:'Renata',tipo:'NPC'},{id:'helm',nome:'Helm',tipo:'NPC',fichaId:'helm_sheet'},{id:'guild',nome:'Grupo de teste',tipo:'Grupo'}],quests:[{id:'legacy_done',nome:'Missão antiga',tipo:'Principal',status:'Concluída',notas:'Já concluída'},{id:'new_q',nome:'Missão em teste',tipo:'Principal',status:'Em andamento',objetivo:'Sephiro',vinculosTexto:[{campo:'objetivo',inicio:0,fim:7,texto:'Sephiro',ref:'npc:n'}]}],eventos:[],diario:[],bestiario:['m'],atlasNodes:[{id:'town',nome:'Beliham',tipo:'Cidade',x:0,y:0,encontros:['m'],pontosInteresse:[{id:'tower',nome:'Torre',encontros:['espectro']}]}],base:{nome:'Casa',cols:3,rows:3,salas:[{id:'room',nome:'Depósito',x:0,y:0,npcIds:['n']}],baus:[{id:'chest',nome:'Baú de teste',roomId:'room',itens:[]}]}}}]));});
 await page.locator('#homeGlobalQuery').fill('Sephiro');await page.locator('#globalSearchResults').getByRole('link',{name:/Sephiro/}).waitFor();
 const globalFilter=page.getByRole('combobox',{name:'Tipo de resultado'});
 assert.equal(await globalFilter.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(21, 20, 20)');
 assert.equal(await page.locator('.global-result-filter svg').count(),1);
 await globalFilter.selectOption('Magia');
 assert.equal(await page.locator('#globalSearchResults').getByRole('link',{name:/Sephiro/}).count(),0);
 await globalFilter.selectOption('Todos');
assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await page.locator('#quickScope').count(),0);await page.evaluate(()=>alert('Teste de aviso'));await page.locator('dialog.qol-notice[open]').getByText('Teste de aviso').waitFor();await page.locator('dialog.qol-notice[open]').getByRole('button',{name:'Entendi'}).click();assert.ok(!native.includes('alert'));
 await open('pages/campanha.html?id=c&chapter=s1');await page.locator('[data-session-id="s1"]').waitFor();await page.locator('.header #globalSearchInput').fill('Sephiro');await page.locator('#headerGlobalSearch #globalSearchResults').getByRole('link',{name:/Sephiro/}).waitFor();assert.equal(await page.locator('dialog[open]').count(),0);await page.keyboard.press('Escape');const chapterGrip=page.getByRole('button',{name:'Reordenar Capítulo 1',exact:true});
 assert.equal(await page.getByRole('button',{name:/Mover acima|Mover abaixo/}).count(),0);
 await chapterGrip.dragTo(page.locator('[data-session-id="s2"]'));
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].sessoes[0].id==='s2');
 await chapterGrip.press('ArrowUp');
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].sessoes[0].id==='s1');
 await open('pages/campanha.html?id=c&chapter=s1');
 assert.equal(await page.locator('[data-session-id]').first().getAttribute('data-session-id'),'s1');
 await page.locator('#richTextEditor [data-rpg-ref="npc:n"]').click();
  const sessionProfile=page.locator('.npc-profile-dialog[open]');
  await sessionProfile.getByRole('button',{name:'Estoque de Poção',exact:true}).waitFor();
  await sessionProfile.getByRole('button',{name:'Fechar',exact:true}).click();
  await page.locator('#sTituloInput').fill('Capítulo revisto');await page.locator('#sTituloInput').blur();await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].sessoes.find(s=>s.id==='s1').historico?.length>0);await page.evaluate(()=>RPGStorage.flush());
 const download=page.waitForEvent('download');await page.getByRole('button',{name:'Exportar capítulo',exact:true}).click();assert.match((await download).suggestedFilename(),/\.json$/);
 await page.locator('[data-world-tab="diario"]').click();await page.locator('.qol-diary-entry').getByText('Missão antiga — Concluída',{exact:true}).waitFor();await page.getByText('Data não registrada',{exact:false}).first().waitFor();await page.getByRole('button',{name:/Descanso curto/}).click();await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.calendario?.hours===1);await page.getByText('Descanso curto',{exact:true}).waitFor();
 await page.locator('[data-world-tab="quests"]').click();await page.getByRole('button',{name:'Editar Missão em teste',exact:true}).click();const quest=page.locator('dialog[open]').last();await quest.getByLabel('Status',{exact:true}).selectOption('Concluída');await quest.evaluate(d=>d.dataset.inlineTest='same');await quest.getByRole('button',{name:'Salvar alterações',exact:true}).click();await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.diario.some(v=>v.origemId==='new_q'&&v.sessaoId==='s1'));await quest.getByRole('heading',{name:'Missão em teste',exact:true}).waitFor();assert.equal(await quest.getAttribute('data-inline-test'),'same');await quest.getByRole('button',{name:'Fechar',exact:true}).click();await quest.waitFor({state:'hidden'});await page.locator('[data-world-tab="diario"]').click();await page.locator('.qol-diary-entry').getByText('Missão em teste — Concluída',{exact:true}).waitFor();assert.equal(await page.locator('.qol-diary-entry').getByText('Missão antiga — Concluída',{exact:true}).count(),1);console.log('Chapter, calendar and quest journal UI passed.');
 await page.locator('[data-world-tab="base"]').click();
 await page.getByRole('button',{name:'Sala retangular',exact:true}).waitFor();
 await page.getByRole('button',{name:'Importar imagem',exact:true}).waitFor();
 await page.getByRole('button',{name:'Oferecer peças'}).click();
 const offers=page.getByRole('dialog',{name:'Oferecer peças da base'});
 await offers.getByRole('checkbox',{name:'Renata'}).check();
 await offers.getByLabel('Oferecer um baú vazio').fill('Baú novo');
 await offers.getByRole('button',{name:'Salvar ofertas'}).click();
 await offers.waitFor({state:'hidden'});
 await page.getByRole('button',{name:'Posicionar NPC Renata',exact:true}).waitFor();
 await page.getByRole('button',{name:'Posicionar Baú Baú novo',exact:true}).waitFor();
 const map=page.getByRole('group',{name:'Mapa da base',exact:true});
 await map.waitFor();
 await page.getByRole('button',{name:'Configurar mapa'}).click();
 const settings=page.getByRole('dialog',{name:'Configurar mapa'});
 await settings.getByLabel('Colunas').fill('9');await settings.getByLabel('Linhas').fill('7');
 await settings.getByRole('button',{name:'Salvar',exact:true}).click();
 await settings.waitFor({state:'hidden'});
 await page.locator('.base-map-editor input[type=file]').setInputFiles({name:'campo.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
 await page.waitForFunction(()=>document.querySelector('.base-map-viewport image')?.getAttribute('href')?.startsWith('data:image/'));
 const screenPoint=(x,y)=>map.evaluate((svg,[x,y])=>{const p=new DOMPoint(x,y).matrixTransform(svg.getScreenCTM());return [p.x,p.y];},[x,y]);
 const clickPoint=async(x,y)=>page.mouse.click(...await screenPoint(x,y));
 async function dragBase(x,y,u,v){
   await page.mouse.move(...await screenPoint(x,y));await page.mouse.down();
   const [a,b]=await screenPoint(u,v);await page.mouse.move(a,b,{steps:7});await page.mouse.up();
 }
 const baseRecord=()=>page.evaluate(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.base);
 await page.getByRole('button',{name:'Sala retangular',exact:true}).click();
 await dragBase(1,1,5,4);
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.base.segments.length===8);
 await page.getByRole('button',{name:'Parede',exact:true}).click();
 await dragBase(6,1,6,4);
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.base.segments.length===9);
 await page.getByRole('button',{name:'Porta',exact:true}).click();
 await clickPoint(3,1);
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.base.segments.some(s=>s.kind==='door'));
 await page.getByRole('button',{name:'Selecionar',exact:true}).click();
 await clickPoint(3,1);
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.base.segments.some(s=>s.kind==='door'&&s.open));
 const chest=(await baseRecord()).baus.find(b=>b.nome==='Baú novo');
 for(const [piece,x,y,label] of [['NPC Renata',2.5,2.5,'NPC: Renata'],['Personagem Herói',3.5,2.5,'Personagem: Herói'],['Baú Baú novo',4.5,2.5,'Baú: Baú novo']]){
   await page.getByRole('button',{name:'Posicionar '+piece,exact:true}).click();
   await clickPoint(x,y);await map.getByRole('button',{name:label,exact:true}).waitFor();
   await page.waitForFunction(()=>!document.querySelector('.base-map-editor').hasAttribute('aria-busy'));
 }
 await dragBase(3.5,2.5,3.5,3.5);
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.base.tokens.some(t=>t.refId==='p'&&t.y===3));
 await page.waitForFunction(()=>!document.querySelector('.base-map-editor').hasAttribute('aria-busy'));
 await map.getByRole('button',{name:'Baú: Baú novo',exact:true}).click();
 const chestDialog=page.getByRole('dialog',{name:'Baú novo'});
 await chestDialog.getByRole('columnheader',{name:'Quantidade'}).waitFor();
 await chestDialog.getByRole('combobox',{name:'Item ou moeda'}).selectOption({label:'Poção × 3'});
 await chestDialog.getByRole('spinbutton',{name:'Quantidade'}).fill('2');
 await chestDialog.getByRole('button',{name:'Guardar',exact:true}).click();
 await chestDialog.getByRole('cell',{name:'Poção',exact:true}).waitFor();
 await chestDialog.getByRole('combobox',{name:'Item ou moeda'}).selectOption({label:'Ouro (PO) × 20'});
 await chestDialog.getByRole('spinbutton',{name:'Quantidade'}).fill('10');
 await chestDialog.getByRole('button',{name:'Guardar',exact:true}).click();
 await chestDialog.getByRole('cell',{name:'Ouro (PO)',exact:true}).waitFor();
 await chestDialog.getByRole('button',{name:'Retirar item',exact:true}).click();
 await chestDialog.getByRole('combobox',{name:'Item ou moeda'}).selectOption({label:'Ouro (PO) × 10'});
 await chestDialog.getByRole('spinbutton',{name:'Quantidade'}).fill('3');
 await chestDialog.getByRole('button',{name:'Retirar',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_fichas_v1')).find(f=>f.id==='p').moedas.ouro===13);
 await chestDialog.getByRole('combobox',{name:'Item ou moeda'}).selectOption({label:'Poção × 2'});
 await chestDialog.getByRole('spinbutton',{name:'Quantidade'}).fill('1');
 await chestDialog.getByRole('button',{name:'Retirar',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_fichas_v1')).find(f=>f.id==='p').equipment[0].qty===2);
 await chestDialog.getByRole('button',{name:'Fechar',exact:true}).click();
 await open('pages/campanha.html?view=base&id=c');
 await page.getByRole('group',{name:'Mapa da base'}).getByRole('button',{name:'Baú: Baú novo',exact:true}).waitFor();
 assert.equal(await page.getByRole('button',{name:'Oferecer peças',exact:true}).count(),0);
 assert.equal((await baseRecord()).baus.find(b=>b.id===chest.id).moedas.ouro,7);
 const mapDownload=page.waitForEvent('download');
 await page.getByRole('button',{name:'Exportar mapa',exact:true}).click();
 const exported=await mapDownload,exportedPath=await exported.path();
 const portable=JSON.parse(fs.readFileSync(exportedPath,'utf8'));
 assert.equal(portable.cols,9);assert.equal(portable.rows,7);assert.ok(portable.image.url);
 assert.ok(portable.markers.some(m=>m.name==='Baú novo'&&m.kind==='chest'));
 assert.equal(portable.itens,undefined);
 await open('pages/tracker-advanced.html');
 await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 await page.locator('#baseMapFile').setInputFiles({name:'base_mapa.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(portable))});
 await page.getByRole('dialog',{name:'Confirmar ação'}).getByRole('button',{name:'Confirmar',exact:true}).click();
 await page.waitForFunction(async()=>{const s=await AdvancedMap.snapshot();return s.settings.cols===9&&s.image?.blob&&s.dungeon.segments.some(v=>v.kind==='door'&&v.open)&&s.baseMarkers.some(m=>m.name==='Baú novo')&&s.combatants.length===0;});
 await page.locator('#baseMapLandmarks').getByText('Baú novo',{exact:true}).last().waitFor();
 await open('pages/campanha.html?id=c&chapter=s1');
 console.log('Base map construction, chest transactions and Tracker import passed.');
 const scenario=page.locator('#sceneList tr').filter({hasText:'Ensaio de cenário'});
 await scenario.getByRole('button',{name:'Editar',exact:true}).click();
 await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 const snapshot=async()=>page.evaluate(async()=>{
   const s=await AdvancedMap.snapshot(),f=s.combatants[0];
   return {hp:f?.hpCur,round:s.round,position:f?s.positions.find(v=>v[0]===f.id)?.[1]:null,fog:s.fog};
 });
 const dbState=key=>page.evaluate(key=>new Promise((ok,no)=>{
   const request=indexedDB.open('rpg_scenarios',1);request.onerror=no;
   request.onsuccess=()=>{const db=request.result,tx=db.transaction('scenes','readonly'),r=tx.objectStore('scenes').get(key);
     tx.oncomplete=()=>{db.close();ok(r.result?{hp:r.result.combatants?.[0]?.hpCur,round:r.result.round,resume:r.result.resumeAvailable}:null);};
     tx.onerror=no;
   };
 }),key);
 await page.evaluate(()=>{
   importFicha('m','monster');const mob=combatants[0];mob.hpMax=20;mob.hpCur=20;round=1;
   AdvancedMap.positions.set(mob.id,{col:2,row:3});AdvancedMap.setFogCell({col:3,row:3},true);AdvancedMap.drawTokens();
 });
 // This combatant is shared across all three maps.
 await page.locator('#combatantList .phase-pin').click();
 // Create three maps with distinguishable image bytes, grids and placements.
 const phase=n=>page.locator('#phaseList button').nth(n-1);
 const imageFor=async n=>{
   const buffer=Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
   buffer[13]=n;
   await page.locator('#phaseFile').setInputFiles({name:'deck'+n+'.gif',mimeType:'image/gif',buffer});
   await page.waitForFunction(async n=>(await AdvancedMap.snapshot()).image?.blob?.name==='deck'+n+'.gif',n);
 };
 const deck=async()=>page.evaluate(async()=>{
   const s=await AdvancedMap.snapshot();
   return [s.phaseIndex+1,s.settings.cols,new Uint8Array(await s.image.blob.arrayBuffer())[13],s.positions[0][1].col];
 });
 await imageFor(1);
 await page.locator('#phaseAdd').click();
 assert.deepEqual(await deck(),[2,16,1,2]);
 await imageFor(2);
 await page.locator('[data-map-panel="grid"]').click();
 await page.locator('#gridCols').fill('22');await page.locator('#gridCols').press('Tab');
 await page.evaluate(()=>{
   AdvancedMap.positions.set(combatants[0].id,{col:10,row:6});
   AdvancedMap.setFogCell({col:4,row:3},true);AdvancedMap.drawTokens();
 });
 await page.locator('#phaseAdd').click();
 await imageFor(3);
 await page.locator('#gridCols').fill('28');await page.locator('#gridCols').press('Tab');
 await page.evaluate(()=>{AdvancedMap.positions.set(combatants[0].id,{col:13,row:4});AdvancedMap.drawTokens();});
 await page.locator('[data-map-panel="grid"]').click();
 await page.locator('#phaseRename').click();
 await page.getByRole('dialog',{name:'Preencher informação'}).getByRole('textbox').fill('Submerso');
 await page.getByRole('dialog',{name:'Preencher informação'}).getByRole('button',{name:'Confirmar'}).click();
 await phase(3).getByText('Fase 3 · Submerso').waitFor();
 assert.deepEqual(await deck(),[3,28,3,13]);
 await phase(1).click();
 assert.deepEqual(await deck(),[1,16,1,2]);
 await phase(2).click();
 assert.deepEqual(await deck(),[2,22,2,10]);
 await phase(3).click();
 await page.getByRole('button',{name:'Salvar cenário',exact:true}).click();
 await page.getByText('✓ Cenário salvo',{exact:true}).waitFor();
 const preset={hp:20,round:1,position:{col:2,row:3},fog:['3,3']};
 assert.deepEqual(await deck(),[3,28,3,13]);
 await page.evaluate(async()=>{combatants[0].hpCur=19;AdvancedMap.drawTokens();await RPGSceneAutosave.flush();});
 assert.equal(await dbState('scene_qol:prepare-auto'),null);
 assert.equal((await dbState('scene_qol:template')).hp,20);
 await open('pages/campanha.html?id=c&chapter=s1');
 await scenario.getByRole('button',{name:'Jogar',exact:true}).click();
 await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 assert.deepEqual(await snapshot(),preset);
 await page.evaluate(async()=>{
   const mob=combatants[0];mob.hpCur=8;round=4;
   AdvancedMap.positions.set(mob.id,{col:5,row:3});AdvancedMap.setFogCell({col:3,row:3},false);AdvancedMap.drawTokens();await RPGSceneAutosave.flush();
 });
 assert.equal((await dbState('scene_qol:template')).hp,20);
 assert.equal((await dbState('scene_qol:run')).hp,8);
 assert.deepEqual(await deck(),[1,16,1,5]);
 const budget=await page.evaluate(()=>{combatants[0].hpTemp=3;combatants[0].conditions=['Caído'];return AdvancedCombat.snapshotSession();});
 await phase(3).click();
 assert.deepEqual(await deck(),[3,28,3,13]);
 await phase(2).click();
 assert.deepEqual(await deck(),[2,22,2,10]);
 assert.deepEqual(await snapshot(),{hp:8,round:4,position:{col:10,row:6},fog:['3,3','4,3']});
 assert.deepEqual(await page.evaluate(()=>AdvancedCombat.snapshotSession()),budget);
 assert.deepEqual(await page.evaluate(()=>[combatants[0].hpTemp,combatants[0].conditions]),[3,['Caído']]);
 await page.evaluate(()=>RPGSceneAutosave.flush());await page.reload();
 await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 assert.deepEqual(await deck(),[2,22,2,10]);
 await phase(1).click();
 await page.locator('#phaseCarry').check();
 await phase(3).click();
 assert.deepEqual(await deck(),[3,28,3,5]);
 await page.locator('#phaseCarry').uncheck();
 await page.locator('#phaseRemove').click();
 await page.getByRole('dialog',{name:'Confirmar ação'}).getByRole('button',{name:'Confirmar',exact:true}).click();
 await phase(3).waitFor({state:'detached',timeout:5000});
 assert.equal(await page.locator('#phaseList button').count(),2);
 assert.deepEqual(await deck(),[2,22,2,10]);
 await phase(1).click();
 await page.evaluate(()=>RPGSceneAutosave.flush());
 console.log('Three map phases, shared combat, movement and phase recovery passed.');
 await page.reload();await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 assert.deepEqual(await snapshot(),{hp:8,round:4,position:{col:5,row:3},fog:[]});

 const tester=await ctx.newPage();
 await tester.goto(url+'/pages/tracker-advanced.html?scene=scene_qol&mode=run');
 await tester.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 async function resetScenario(){
   await page.getByRole('button',{name:'Resetar',exact:true}).click();
   await page.getByText('Restaurar o mapa, os combatentes e a rodada da última versão salva deste cenário?',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Sim, Resetar',exact:true}).click();
   await page.getByText('✓ Cenário restaurado ao último salvamento',{exact:true}).waitFor();
 }
 await resetScenario();
 assert.deepEqual(await snapshot(),preset);
 assert.equal((await dbState('scene_qol:run')).resume,false);
 await tester.evaluate(async()=>{combatants[0].hpCur=2;AdvancedMap.drawTokens();await RPGSceneAutosave.flush();});
 await tester.getByText('Este combate foi reiniciado em outra aba.',{exact:true}).waitFor();
 assert.equal((await dbState('scene_qol:run')).hp,20);
 await tester.close();

 await page.evaluate(()=>{combatants[0].hpCur=15;AdvancedMap.drawTokens();});
 await page.getByRole('button',{name:'Salvar estado no cenário',exact:true}).click();
 await page.getByRole('dialog',{name:'Confirmar ação'}).getByRole('button',{name:'Confirmar',exact:true}).click();
 await page.getByText('✓ Cenário salvo',{exact:true}).waitFor();
 assert.equal((await dbState('scene_qol:template')).hp,15);
 await page.evaluate(async()=>{combatants[0].hpCur=6;AdvancedMap.drawTokens();await RPGSceneAutosave.flush();});
 await open('pages/campanha.html?id=c&chapter=s1');
 await scenario.getByRole('button',{name:'Jogar',exact:true}).click();
 await page.getByRole('dialog',{name:'Jogar cenário'}).getByRole('button',{name:'Jogar do cenário salvo'}).click();
 await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 assert.deepEqual(await snapshot(),{...preset,hp:15});
 await resetScenario();
 assert.equal((await snapshot()).hp,15);
 await open('pages/campanha.html?id=c&chapter=s1');
 console.log('Saved scenery, optional combat resume and reset passed.');

 await page.locator('[data-world-tab="eventos"]').click();
 const ev=page.locator('.event-table');
 await ev.getByRole('columnheader',{name:'Prazo'}).waitFor();
 await page.getByRole('button',{name:/Novo evento/}).click();
 assert.equal(await page.locator('dialog[open]').count(),0);
 await ev.getByLabel('Título',{exact:true}).fill('Rumor');
 await ev.getByLabel('Gatilho de ativação',{exact:true}).fill('Chegar ao porto');
 await ev.getByLabel('Status',{exact:true}).selectOption('Concluída');
 await ev.getByLabel('Objetivo',{exact:true}).fill('Investigar o porto');
 await ev.getByRole('button',{name:'Vincular ficha de monstro'}).click();
 await ev.getByRole('searchbox',{name:'Buscar criatura para adicionar'}).fill('Aranha');
 await ev.getByRole('button',{name:'Adicionar Aranha das ruínas',exact:true}).click();
 assert.ok(await ev.getByRole('button',{name:'Aranha das ruínas vinculado'}).isDisabled());
 await ev.locator('.event-editing').getByRole('button',{name:'Salvar',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.diario.some(v=>v.nome==='Rumor — Concluída'));
 await ev.getByRole('button',{name:'Aranha das ruínas · ND 10'}).waitFor();
 assert.equal(await ev.locator('input, textarea, select').count(),0);
 await ev.getByRole('button',{name:'Editar',exact:true}).click();
 assert.equal(await page.locator('dialog[open]').count(),0);
 await ev.getByLabel('Objetivo',{exact:true}).fill('Rascunho');
 await ev.getByRole('button',{name:'Desvincular Aranha das ruínas'}).click();
 await ev.locator('.event-editor').getByRole('button',{name:'Cancelar',exact:true}).click();
 await ev.getByText('Investigar o porto',{exact:true}).waitFor();
 await ev.getByRole('button',{name:'Aranha das ruínas · ND 10'}).waitFor();
 await ev.getByRole('button',{name:'Editar',exact:true}).click();
 await ev.getByLabel('Objetivo',{exact:true}).fill('Explorar as docas');
 await ev.locator('.event-editor').getByRole('button',{name:'Salvar',exact:true}).click();
 await ev.getByText('Explorar as docas',{exact:true}).waitFor();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.eventos.some(v=>v.objetivo==='Explorar as docas'&&v.monstrosVinculados.includes('aranha')));
 await page.locator('.qol-event-story').waitFor();await page.locator('.qol-event-side').waitFor();
 const storyBox=await page.locator('.qol-event-story').boundingBox(),sideBox=await page.locator('.qol-event-side').boundingBox();
 assert.ok(Math.abs(storyBox.height-sideBox.height)<=1);
 // Round-trip a single event through the UI without changing the local completion status.
 {
   const pending=page.waitForEvent('download');
   await ev.getByRole('button',{name:'Exportar evento Rumor',exact:true}).click();
   const data=JSON.parse(fs.readFileSync(await (await pending).path(),'utf8'));
   assert.equal(data.eventos.length,1);
   assert.deepEqual(data.eventos[0].monstrosVinculados,['aranha']);
   data.eventos[0].notas='Uma pista no cais';
   data.eventos[0].status='Disponível';
   const chooser=page.waitForEvent('filechooser');
   await page.getByRole('button',{name:'Importar evento',exact:true}).click();
   await (await chooser).setFiles({name:'evento.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
   const preview=page.getByRole('dialog',{name:'Importar evento'});
   await preview.getByRole('button',{name:'Confirmar atualização'}).click();
   await ev.getByText('Uma pista no cais',{exact:true}).waitFor();
   const saved=await page.evaluate(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook);
   assert.deepEqual(saved.eventos.filter(x=>x.nome==='Rumor').map(x=>x.status),['Concluída']);
   assert.equal(saved.diario.filter(x=>x.nome==='Rumor — Concluída').length,1);
 }
 // References in read mode persist immediately. Editor links remain part of the draft.
 {
   const pick=async(type,name)=>{
     await page.locator('.session-link-menu').getByRole('button',{name:/^Vincular/}).click();
     const dialog=page.locator('.session-link-dialog[open]');
     await dialog.getByLabel('Tipo de referência').selectOption(type);
     await dialog.getByRole('searchbox').fill(name);
     await dialog.locator('.worldbook-picker-row').filter({hasText:name}).getByRole('button',{name:'Vincular'}).click();
   };
   const right=async node=>{
     await node.selectText();
     await node.click({button:'right',position:{x:12,y:12}});
   };
   const objective=ev.getByText('Explorar as docas',{exact:true}).first();
   await right(objective);
   await pick('npc','Sephiro');
   const npc=ev.locator('[data-rpg-ref="npc:n"]');
   await npc.click();
   const profile=page.locator('.npc-profile-dialog[open]');
   await profile.getByRole('heading',{name:'Sephiro'}).waitFor();
   await profile.getByRole('button',{name:'Estoque de Poção',exact:true}).waitFor();
   await profile.getByRole('button',{name:'Registrar venda de Poção',exact:true}).waitFor();
   for(const width of [320,390,768,1440]){
     await page.setViewportSize({width,height:900});
     const layout=await profile.evaluate(d=>{
       const rects=[...d.querySelectorAll('.npc-profile-field dd')].map(e=>e.getBoundingClientRect());
       const rows=[...d.querySelectorAll('.npc-shop-line')].map(row=>{
         const outer=row.getBoundingClientRect(),body=row.querySelector('.npc-shop-description').getBoundingClientRect(),
         actions=row.querySelector('.npc-shop-purchase'),parts=[...actions.children].map(e=>e.getBoundingClientRect());
         return row.scrollWidth<=row.clientWidth+1&&parts.every(p=>p.left>=outer.left&&p.right<=outer.right&&p.top>=outer.top&&p.bottom<=outer.bottom)&&
           parts.every((p,i)=>i===0||p.left>=parts[i-1].right)&&
           (body.right<=parts[0].left||body.bottom<=parts[0].top)&&
           [...actions.querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth+1);
       });
       return {equal:rects.every(r=>Math.abs(r.width-rects[0].width)<=1&&Math.abs(r.height-rects[0].height)<=1),rows,fit:d.scrollWidth<=d.clientWidth+1};
     });
     assert.ok(layout.equal&&layout.fit&&layout.rows.length===2&&layout.rows.every(Boolean),'NPC profile and shop at '+width+'px: '+JSON.stringify(layout));
   }
   await profile.getByRole('button',{name:'Fechar',exact:true}).click();
   await ev.getByRole('button',{name:'Editar',exact:true}).click();
   const objectiveInput=ev.getByLabel('Objetivo',{exact:true});
   await objectiveInput.press('Control+Home');
   await page.keyboard.insertText('Primeiro: ');
   await ev.locator('.event-editing').getByRole('button',{name:'Salvar',exact:true}).click();
   await ev.locator('p [data-rpg-ref="npc:n"]').waitFor();
   assert.equal(await npc.innerText(),'Explorar as docas');
   await page.locator('[data-world-tab="quests"]').click();
   await page.locator('.quest-title').filter({hasText:'Missão em teste'}).click();
   const form=page.locator('.quest-dialog[open]');
   await form.locator('[data-rpg-ref="npc:n"]').click();
   const questProfile=page.locator('.npc-profile-dialog[open]');
   await questProfile.getByRole('button',{name:'Estoque de Poção',exact:true}).waitFor();
   await questProfile.getByRole('button',{name:'Fechar',exact:true}).click();
   await form.evaluate(d=>d.dataset.inlineTest='same');
   await form.getByRole('button',{name:'Editar',exact:true}).click();
   assert.equal(await form.getAttribute('data-inline-test'),'same');
   await form.getByLabel('Objetivo',{exact:true}).fill('Rascunho descartado');
   await form.getByRole('button',{name:'Cancelar',exact:true}).click();
   await form.getByRole('heading',{name:'Missão em teste',exact:true}).waitFor();
   assert.equal(await form.getAttribute('data-inline-test'),'same');
   assert.equal(await form.getByText('Rascunho descartado',{exact:true}).count(),0);
   await form.getByRole('button',{name:'Editar',exact:true}).click();
   const notes=form.getByLabel('Anotações',{exact:true});
   await notes.fill('O guardião');
   await notes.selectText();
   assert.equal(await notes.evaluate(n=>n.value.slice(n.selectionStart,n.selectionEnd)),'O guardião');
   await notes.click({button:'right',position:{x:35,y:17}});
   await pick('monster','Lobo');
   await form.locator('[data-rpg-ref="sheet:m"]').waitFor();
   await form.getByRole('button',{name:'Vincular ficha de monstro'}).click();
   const questSearch=form.getByRole('searchbox',{name:'Buscar criatura para adicionar'});
   await questSearch.fill('Lobo');
   await form.getByRole('button',{name:'Adicionar Lobo',exact:true}).click();
   await questSearch.fill('Aranha');
   await form.getByRole('button',{name:'Adicionar Aranha das ruínas',exact:true}).click();
   await form.getByRole('button',{name:'Salvar alterações',exact:true}).click();
   await form.getByRole('heading',{name:'Missão em teste',exact:true}).waitFor();
   assert.equal(await form.getAttribute('data-inline-test'),'same');
   await form.getByRole('button',{name:'Aranha das ruínas · ND 10',exact:true}).waitFor();
   assert.equal(await form.locator('textarea').count(),0);
   assert.equal(await form.locator('.quest-monster-links button').count(),2);
   for(const width of [390,1440]){
     await page.setViewportSize({width,height:900});
     const cards=await form.locator('.quest-monster-links button').evaluateAll(els=>els.map(e=>e.getBoundingClientRect().toJSON()));
     assert.ok(cards[1].top>=cards[0].bottom+8,'Quest monster sheets should be vertically spaced at '+width+'px');
     assert.ok(Math.abs(cards[0].left-cards[1].left)<=1&&Math.abs(cards[0].width-cards[1].width)<=1);
   }
   const monster=form.locator('[data-rpg-ref="sheet:m"]');
   assert.equal(await monster.innerText(),'O guardião');
   const [sheet]=await Promise.all([page.waitForEvent('popup'),monster.click()]);
   assert.ok(sheet.url().endsWith('/monstros.html?id=m'));
   await sheet.close();
   await form.getByRole('button',{name:'Fechar',exact:true}).click();
   await page.locator('[data-world-tab="diario"]').click();
   const entry=page.locator('.qol-diary-entry').filter({hasText:'Missão antiga — Concluída'});
   await right(entry.locator('p'));
   await pick('sheet','Herói');
   await entry.locator('[data-rpg-ref="sheet:p"]').waitFor();
   await open('pages/campanha.html?id=c&chapter=s1');
   await page.locator('[data-world-tab="diario"]').click();
   const hero=entry.locator('[data-rpg-ref="sheet:p"]');
   await hero.click({button:'right'});
   await page.locator('.session-link-menu').getByText('Remover vínculo').click();
   await page.waitForFunction(()=>!JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.diario.some(v=>v.vinculosTexto?.some(x=>x.ref==='sheet:p')));
   await entry.getByText('Já concluída',{exact:true}).waitFor();
   assert.equal(await hero.count(),0);
   console.log('Event, quest and journal text references passed.');
 }
 await page.locator('[data-world-tab="atlas"]').click();
 await page.getByRole('button',{name:'Encontros de Beliham (2)',exact:true}).click();
 let encounters=page.locator('dialog[open]');
 await encounters.getByText('Lobo',{exact:true}).waitFor();
 await encounters.getByText('ND 1/4',{exact:true}).waitFor();
 await encounters.getByRole('button',{name:'Editar encontros do local'}).click();
 let editor=page.locator('dialog[open]').last();
 const folder=editor.getByRole('button',{name:/Criaturas das ruínas/});
 await folder.click();
 const spider=editor.locator('.worldbook-picker-row').filter({hasText:'Aranha das ruínas'});
 assert.ok(await spider.evaluate(row=>{
   const r=row.getBoundingClientRect(),folder=row.closest('.monster-picker-folder').getBoundingClientRect(),list=row.closest('.monster-folder-picker').getBoundingClientRect();
   return r.top>=folder.top&&r.bottom<=folder.bottom&&r.top>=list.top&&r.bottom<=list.bottom;
 }), 'The first creature in a large folder is visible immediately');
 const addSpider=spider.getByRole('button',{name:'Adicionar Aranha das ruínas'});
 assert.equal(await addSpider.textContent(),'+');
 await addSpider.click();
 assert.equal(await spider.getByRole('button',{name:'Aranha das ruínas vinculado'}).isDisabled(),true);
 await editor.locator('.qol-encounter-list').getByText('Aranha das ruínas',{exact:true}).waitFor();
 await editor.getByRole('button',{name:'Salvar',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.atlasNodes[0].encontros.includes('aranha'));

 await page.getByRole('button',{name:'Encontros de Beliham (3)',exact:true}).click();
 encounters=page.locator('dialog[open]');
 for(const width of [320,390,1440]){
   await page.setViewportSize({width,height:900});
   const alignment=await encounters.evaluate(dialog=>{
     const x=el=>Math.round(el.getBoundingClientRect().x);
     const local=[...dialog.querySelectorAll(':scope > .qol-box .qol-encounter-row')];
     const point=dialog.querySelector('.atlas-encounter-points .qol-encounter-row');
     const footer=[...dialog.querySelectorAll('.atlas-encounter-actions button')].map(b=>b.getBoundingClientRect());
     return {names:local.map(row=>x(row.firstChild)),nd:[...local,point].map(row=>x(row.children[1])),
       sheet:[...local,point].map(row=>x(row.lastChild)),nested:x(point.firstChild)>x(local[0].firstChild),
       stacked:footer.every((r,i)=>i===0||r.x===footer[0].x&&r.y>=footer[i-1].bottom),
       fits:dialog.scrollWidth<=dialog.clientWidth};
   });
   assert.equal(new Set(alignment.names).size,1);
   assert.equal(new Set(alignment.nd).size,1);
   assert.equal(new Set(alignment.sheet).size,1);
   assert.ok(alignment.nested&&alignment.stacked&&alignment.fits);
 }
 await encounters.getByRole('button',{name:'Pontos de interesse',exact:true}).click();
 await page.locator('dialog[open]').getByRole('button',{name:'Editar',exact:true}).click();
 editor=page.locator('dialog[open]').last();
 const search=editor.getByRole('searchbox',{name:'Buscar criatura para adicionar'});
 await search.fill('aranha das ruinas');
 await editor.locator('.worldbook-picker-row').filter({hasText:'Aranha das ruínas'}).getByRole('button',{name:'Adicionar Aranha das ruínas'}).click();
 await editor.getByRole('button',{name:'Salvar',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.atlasNodes[0].pontosInteresse[0].encontros.includes('aranha'));
 await page.locator('dialog[open]').getByRole('button',{name:'Fechar',exact:true}).click();

 await page.locator('[data-world-tab="bestiario"]').click();
 const wolf=page.locator('.creature-card').filter({has:page.getByRole('heading',{name:'Lobo',exact:true})});
 const wolfHabitat=wolf.getByRole('button',{name:'Habitat',exact:true});
 await wolfHabitat.click();
 let habitat=page.locator('dialog[open]').last();
 await habitat.getByRole('checkbox',{name:'Beliham',exact:true}).uncheck();
 await habitat.getByRole('button',{name:'Salvar habitats',exact:true}).click();
 await page.waitForFunction(()=>!JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.atlasNodes[0].encontros.includes('m'));
 await wolfHabitat.click();
 habitat=page.locator('dialog[open]').last();
 await habitat.getByRole('checkbox',{name:'Beliham',exact:true}).check();
 await habitat.getByRole('button',{name:'Salvar habitats',exact:true}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.atlasNodes[0].encontros.includes('m'));

 assert.equal(await page.getByRole('button',{name:'Variante',exact:true}).count(),0);
 await page.getByRole('heading',{name:'Espectro da torre abandonada das ruínas'}).waitFor();
 for(const width of [320,390,768,1440]){
   await page.setViewportSize({width,height:900});
   const cards=await page.locator('.creature-card').evaluateAll(cards=>cards.map(card=>{
     const actions=[...card.querySelectorAll('.creature-actions .btn')].map(b=>b.getBoundingClientRect());
     const portrait=card.querySelector('.creature-thumb').getBoundingClientRect();
     return {inline:actions.every(r=>r.top===actions[0].top&&r.right<=portrait.left),filled:Math.abs(portrait.bottom-actions[0].bottom)<=1};
   }));
   assert.ok(cards.every(c=>c.inline&&c.filled),'Bestiary cards at '+width+'px');
 }
 console.log('Chapter ordering, Atlas folders and encounter alignment, and Bestiary cards passed.');
 await open('pages/monstros.html?id=m&campaign=c');
 await page.locator('#monsterHabitatList').getByRole('link',{name:'Teste QoL · Beliham',exact:true}).waitFor();
 const editHabitats=page.getByRole('button',{name:'Adicionar ou editar habitats'});
 await editHabitats.click();
 habitat=page.locator('dialog[open]').last();
 assert.equal(await habitat.getByRole('combobox',{name:'Campanha',exact:true}).inputValue(),'c');
 await habitat.getByRole('searchbox',{name:'Buscar local existente'}).fill('torre');
 await habitat.getByRole('checkbox',{name:'Torre',exact:true}).check();
 await habitat.getByRole('textbox',{name:'Criar ou vincular pelo nome'}).fill('Charneca do Lobo');
 await habitat.getByRole('button',{name:'Salvar habitats'}).click();
 await page.locator('#monsterHabitatList').getByRole('link',{name:'Teste QoL · Charneca do Lobo'}).waitFor();
 const newNode=await page.evaluate(()=>{const w=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook,n=w.atlasNodes.find(n=>n.nome==='Charneca do Lobo');
   return {linked:n.encontros.includes('m'),connected:w.atlasLinks.some(l=>l.from===n.id||l.to===n.id),point:w.atlasNodes[0].pontosInteresse[0].encontros.includes('m')};
 });
 assert.deepEqual(newNode,{linked:true,connected:false,point:true});
 await editHabitats.click();
 habitat=page.locator('dialog[open]').last();
 await habitat.getByRole('textbox',{name:'Criar ou vincular pelo nome'}).fill('CHARNECA do lóbo');
 await habitat.getByRole('button',{name:'Salvar habitats'}).click();
 await habitat.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].worldbook.atlasNodes.filter(n=>n.nome==='Charneca do Lobo').length),1);

 const folderEditor=page.locator('#mPasta');
 await page.getByRole('button',{name:'Nova',exact:true}).click();
 await folderEditor.getByRole('textbox',{name:'Nome da pasta'}).fill('Pasta de teste');
 await folderEditor.getByRole('button',{name:'Criar pasta',exact:true}).click();
 await page.getByRole('button',{name:'Renomear pasta Pasta de teste'}).waitFor();
 await page.getByRole('button',{name:'Renomear pasta Criaturas das ruínas'}).click();
 await folderEditor.getByRole('textbox',{name:'Nome da pasta'}).fill('Criaturas do norte');
 await folderEditor.getByRole('button',{name:'Salvar nome'}).click();
 await page.getByRole('button',{name:'Renomear pasta Criaturas do norte'}).waitFor();
 await page.getByRole('button',{name:/Excluir pasta Manual dos Monstros.*Expanded/}).click();
 await page.getByRole('dialog',{name:'Confirmar ação'}).getByRole('button',{name:'Confirmar'}).click();
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_fichas_v1')).find(f=>f.id==='manual').folder==='base');
 await open('pages/monstros.html?id=manual');
 assert.equal(await page.getByRole('button',{name:/Excluir pasta Manual dos Monstros.*Expanded/}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Renomear pasta Criaturas do norte'}).count(),1);

 await page.getByRole('button',{name:'Abrir navegação'}).click();
 const drawer=page.locator('#appDrawer');
 assert.ok(await drawer.locator('.app-role-icon svg path').count());
 await drawer.getByRole('button',{name:'Jogador',exact:true}).click();
 assert.ok(await drawer.locator('.app-role-icon svg circle').count());
 assert.ok(await drawer.getByRole('link',{name:'Fichas de Personagem',exact:true}).locator('svg path').count());
 await drawer.getByRole('button',{name:'Mestre',exact:true}).click();
 await drawer.getByRole('button',{name:'Fechar menu'}).click();
 console.log('Monster habitats, folder management, navigation icons and search filter passed.');
 // A full export/import must preserve each inactive image, too.
 {
   await open('pages/campanha.html?id=c&chapter=s1');
   const download=page.waitForEvent('download');
   await page.evaluate(()=>CampaignBackup.exportComplete({id:'phasezip',nome:'Fases de teste',sessoes:[{id:'s',titulo:'Navio',texto:'',cenarios:[{id:'scene_qol',nome:'Navio'}]}]}));
   const bytes=fs.readFileSync(await (await download).path());
   const imported=await page.evaluate(async data=>{
     await CampaignBackup.importComplete(new File([new Uint8Array(data)],'teste.zip',{type:'application/zip'}));
     const c=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')).find(x=>x.nome==='Fases de teste');
     return c?.sessoes[0].cenarios[0].id;
   },[...bytes]);
   assert.ok(imported&&imported!=='scene_qol');
   await open('pages/tracker-advanced.html?scene='+imported+'&mode=prepare');
   await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
   assert.deepEqual(await deck(),[1,16,1,2]);
   await phase(3).click();assert.deepEqual(await deck(),[3,28,3,13]);
   await phase(2).click();assert.deepEqual(await deck(),[2,22,2,10]);
   await page.locator('#phaseAdd').click();
   await page.setViewportSize({width:390,height:850});
   assert.ok(await page.locator('#mapPhases').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
   await page.setViewportSize({width:1440,height:900});
   await page.getByRole('button',{name:'Salvar cenário',exact:true}).click();
   await page.getByText('✓ Cenário salvo',{exact:true}).waitFor();
   console.log('Full campaign ZIP with phase images and token positions passed.');
 }
 // Unpinned combatants belong to one phase, even when several use the same sheet.
 {
   const loadPhaseScene=async mode=>{
     await open('pages/tracker-advanced.html?scene=phase_pins&mode='+mode);
     await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
   };
   const pins=page.locator('#combatantList .phase-pin');
   const switchTo=n=>page.locator('#phaseList button').nth(n-1).click();
   const checkParty=async ids=>{
     assert.deepEqual(await page.evaluate(()=>combatants.map(c=>c.id)),ids);
     assert.equal(await pins.count(),ids.length);
     assert.equal(await page.locator('#initiativeTrack .init-token').count(),ids.length);
     assert.deepEqual((await page.locator('#mapTokens .map-token').evaluateAll(nodes=>nodes.map(n=>n.dataset.id))).sort(),[...ids].sort());
   };
   await loadPhaseScene('prepare');
   const ids=await page.evaluate(()=>{
     for(let i=0;i<6;i++)importFicha('m','monster');
     combatants[2].hpCur=7;combatants[4].hpCur=3;currentTurn=4;render();
     return combatants.map(c=>c.id);
   });
   const shared=[ids[2],ids[4]];
   await checkParty(ids);
   assert.equal(await page.locator('.phase-pin[aria-pressed=true]').count(),0);
   await pins.nth(2).click();await pins.nth(4).click();
   await page.locator('#phaseAdd').click();
   await checkParty(shared);
   assert.equal(await page.evaluate(()=>combatants[currentTurn].id),ids[4]);
   const reinforcement=await page.evaluate(()=>{importFicha('m','monster');return combatants.at(-1).id;});
   await page.locator('#phaseAdd').click();
   await checkParty(shared);
   await page.getByRole('button',{name:'Salvar cenário',exact:true}).click();
   await page.getByText('✓ Cenário salvo',{exact:true}).waitFor();
   await loadPhaseScene('run');
   await checkParty(ids);
   await switchTo(2);
   await checkParty([...shared,reinforcement]);
   await page.evaluate(()=>{
     combatants[0].hpCur=2;combatants[0].hpTemp=4;combatants[0].conditions=['Caído'];
     render();AdvancedCombat.consume(combatants[0].id,1.5);
   });
   await switchTo(3);
   await checkParty(shared);
   assert.deepEqual(await page.evaluate(()=>[combatants[0].hpCur,combatants[0].hpTemp,combatants[0].conditions,AdvancedCombat.remaining(combatants[0].id)]),[2,4,['Caído'],7.5]);
   await pins.first().click();
   await page.evaluate(()=>RPGSceneAutosave.flush());
   await page.reload();await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
   await checkParty(shared);
   await switchTo(1);
   await checkParty(ids.filter(x=>x!==ids[2]));
   await switchTo(2);
   await checkParty([ids[4],reinforcement]);
   await switchTo(3);
   await checkParty(shared);
   assert.equal(await page.evaluate(()=>combatants[0].hpCur),2);
   await pins.last().click();
   await page.locator('#phaseAdd').click();
   await checkParty([]);
   await switchTo(3);
   await checkParty(shared);
   await page.evaluate(()=>RPGSceneAutosave.flush());
   console.log('Pinned combatants, local reinforcements, HP and phase recovery passed.');
 }
 // Sheet colors may match the app button surface. Keep both actions readable.
 {
   await open('pages/tracker-advanced.html?scene=contrast_test&mode=prepare');
   await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
   const results=await page.evaluate(()=>{
     const luminance=rgb=>rgb.match(/\d+/g).slice(0,3).reduce((sum,channel,index)=>{
       const x=Number(channel)/255;
       return sum+[.2126,.7152,.0722][index]*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
     },0);
     const original=dark,checks=[];
     importFicha('p','player');
     try{
       for(const mode of [true,false]){
         dark=mode;applyTheme();
         for(const customAccent of ['#000000','#10263f','#4a6bc8','#ffffff']){
           const c=combatants[0];
           c.fichaTheme={colors:{customAccent,customBg:'#10394e'}};
           c.dead=customAccent==='#4a6bc8';c.hpCur=c.dead?0:10;
           render();
           const card=document.querySelector('#combatantList .c-card');
           for(const selector of ['.inspect-ficha','.spell-button']){
             const button=card.querySelector(selector),style=getComputedStyle(button);
             const a=luminance(style.color),b=luminance(style.backgroundColor);
             checks.push({mode,customAccent,selector,color:style.color,border:style.borderTopColor,
               background:style.backgroundColor,body:getComputedStyle(document.body).backgroundColor,
               ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),
               opacity:Number(style.opacity)*Number(getComputedStyle(card).opacity),
               disabled:button.matches(':disabled')});
           }
         }
       }
     }finally{dark=original;applyTheme();resetCombat();}
     return checks;
   });
   for(const check of results){
     const ink=check.mode?'rgb(255, 255, 255)':'rgb(0, 0, 0)';
     assert.equal(check.color,ink);
     assert.equal(check.border,ink);
     if(!check.mode){
       assert.equal(check.background,'rgb(255, 255, 255)');
       assert.equal(check.body,'rgb(255, 255, 255)');
     }
     assert.ok(check.ratio>=4.5&&check.opacity===1,JSON.stringify(check));
     assert.equal(check.disabled,check.selector==='.spell-button'&&check.customAccent==='#4a6bc8');
   }
   console.log('Inspect and ability contrast in both tracker themes passed.');
 }
 // Campaign NPCs are available in both trackers, without creating extra sheets.
 for(const tracker of ['tracker','tracker-advanced']){
   await open('pages/'+tracker+'.html');
   if(tracker==='tracker-advanced')await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
   const before=await page.evaluate(()=>loadAllFichas().length);
   await page.evaluate(()=>{openImportModal({col:1,row:1});showNpcsImport();});
   const modal=page.locator('#importModal');
   await modal.getByLabel('Campanha dos NPCs').selectOption('c');
   assert.equal(await modal.getByRole('button',{name:'Adicionar NPC Grupo de teste'}).count(),0);
   await modal.getByRole('button',{name:'Adicionar NPC Helm',exact:true}).click();
   await modal.getByRole('button',{name:'Adicionar NPC Renata',exact:true}).click();
   const result=await page.evaluate(()=>{
     const linked=combatants.find(c=>c.campaignNpcId==='helm'),basic=combatants.find(c=>c.campaignNpcId==='n2');
     return {linked:[linked.name,linked.type,linked.fichaId,linked.hpMax,linked.ac,linked.init,linked.attrs[0].val],basic:[basic.name,basic.type,basic.fichaId,basic.hpMax,basic.hpCur,basic.ac,basic.init,basic.attrs.map(a=>a.val)],count:loadAllFichas().length,
       placed:window.AdvancedMap?AdvancedMap.positions.get(basic.id):null};
   });
   assert.deepEqual(result.linked,['Helm','neutral','helm_sheet',42,17,3,18]);
   assert.deepEqual(result.basic,['Renata','neutral',null,5,5,10,0,[0,0,0,0,0,0]]);
   assert.equal(result.count,before);
   if(tracker==='tracker-advanced')assert.deepEqual(result.placed,{col:1,row:1});
   await modal.getByRole('button',{name:'Remover NPC Renata',exact:true}).click();
   await modal.getByRole('button',{name:'Remover NPC Helm',exact:true}).click();
   await modal.getByRole('button',{name:'Fechar',exact:true}).click();
   assert.equal(await page.evaluate(()=>combatants.filter(c=>c.campaignNpcId==='helm'||c.campaignNpcId==='n2').length),0);
   if(tracker==='tracker-advanced')await page.evaluate(()=>RPGSceneAutosave.flush());
 }
 console.log('Campaign NPC imports, linked sheets, basic attributes and map placement passed.');
 const pages=['index.html',...fs.readdirSync(path.join(root,'pages')).filter(x=>x.endsWith('.html')).map(x=>'pages/'+x)];
 for(const width of [390,768,1440]){await page.setViewportSize({width,height:900});for(const p of pages){await open(p);const layout=await page.evaluate(()=>{const w=document.documentElement.clientWidth,els=[...document.querySelectorAll('.header-actions > button,.header-actions > a,.header-actions > form')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';}),rects=els.map(e=>({name:e.id||e.textContent.trim(),r:e.getBoundingClientRect()})),bad=[];for(let i=0;i<rects.length;i++)for(let j=i+1;j<rects.length;j++){const a=rects[i].r,b=rects[j].r;if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2)bad.push(rects[i].name+' / '+rects[j].name);}return {overflow:Math.max(0,document.documentElement.scrollWidth-w),overlaps:bad};});console.log(width+'px '+p+' overflow='+layout.overflow+' overlaps='+layout.overlaps.join(','));assert.deepEqual(layout.overlaps,[],p+' at '+width+'px');assert.equal(layout.overflow,0,p+' page overflow at '+width+'px');}}
 assert.deepEqual(errors,[]);await ctx.close();console.log('Responsive header checks passed for '+pages.length+' pages at 390, 768 and 1440 px.');
 }finally{await browser.close();server.close();}})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
