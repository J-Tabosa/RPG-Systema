const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml'};
const server=http.createServer((req,res)=>{const name=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!name.startsWith(root+path.sep)){res.writeHead(403);return res.end();}const file=fs.existsSync(name)&&fs.statSync(name).isDirectory()?path.join(name,'index.html'):name;if(!fs.existsSync(file)){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext(),page=await ctx.newPage(),errors=[];
 page.on('pageerror',e=>errors.push(page.url()+' '+e.stack));page.on('dialog',d=>d.accept());
 await ctx.addInitScript(()=>window.addEventListener('rpg-storage-loaded',()=>{window.__rpgReady=true;},{once:true}));
 await page.goto(url+'/index.html');
 await page.evaluate(()=>{const c={id:'legacy_c',nome:'Campanha anterior',descricao:'Original',participantes:[],sessoes:[],worldbook:{quests:[],eventos:[],npcs:[],bestiario:[]}};localStorage.setItem('rpg_campanhas_v1',JSON.stringify([c]));localStorage.setItem('rpg_fichas_v1','[]');localStorage.setItem('rpg_monstros_pastas','[]');localStorage.setItem('rpg_gerador_custom_v1',JSON.stringify({racas:[{id:'elfo_teste',nome:'Elfo',desc:'Teste',subcategoria:'geral',tamanho:'Médio',velocidade:9}],classes:[],profissoes:[],personalidades:[],estilos:[]}));localStorage.setItem('rpg_theme','dark');for(let i=0;;i++){try{localStorage.setItem('fixture_padding_'+i,'x'.repeat(65536));}catch(_){break;}}});
 async function open(p){await page.goto(url+'/pages/'+p+'.html');await page.waitForFunction(()=>window.__rpgReady===true,{timeout:30000});await page.evaluate(()=>RPGStorage.flush());}
 await open('campanha');assert.match(await page.locator('body').innerText(),/Campanha anterior/i);
 const before=await page.evaluate(()=>({legacy:localStorage.getItem('rpg_campanhas_v1'),old:JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0].id,theme:localStorage.getItem('rpg_theme'),custom:JSON.parse(RPGStorage.getItem('rpg_gerador_custom_v1')).racas[0].nome}));assert.deepEqual(before,{legacy:null,old:'legacy_c',theme:'dark',custom:'Elfo'});
 const bytes=await page.evaluate(async()=>{const sheet={id:'new_monster',name:'Fera de teste',type:'monster',folder:'base',attrs:[],combat:[],habilidades:[],equipment:[],skills:[]};const c={id:'incoming',nome:'Campanha de importação',descricao:'Teste',participantes:[],sessoes:[{id:'ch1',titulo:'Capítulo I',texto:'<p>Teste</p>',monstrosVinculados:['new_monster'],cenarios:[]}],worldbook:{bestiario:[],npcs:[],quests:[{id:'q1',nome:'Contrato',monstrosVinculados:['new_monster']}],eventos:[{id:'e1',nome:'Rumor',monstrosVinculados:['new_monster']}]}};const manifest={format:'RPG-Systema-campaign',version:1,campaign:'campaign.json',sheets:[{id:'new_monster',file:'sheets/0.json'}],scenes:[],photos:[],folders:[],missing:[]};const enc=new TextEncoder(),entries=[['manifest.json',manifest],['campaign.json',c],['sheets/0.json',sheet]].map(([k,v])=>[k,enc.encode(JSON.stringify(v))]);return Array.from(new Uint8Array(await RPGBackupZip.pack(entries).arrayBuffer()));});
 await page.locator('input[type=file][accept*=".zip"]').setInputFiles({name:'teste.zip',mimeType:'application/zip',buffer:Buffer.from(bytes)});
 await page.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')||'[]').length===2);await page.evaluate(()=>RPGStorage.flush());
 await open('campanha');const after=await page.evaluate(()=>{const c=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[1],s=JSON.parse(RPGStorage.getItem('rpg_fichas_v1'));return {campaign:c.nome,links:[c.sessoes[0].monstrosVinculados[0],c.worldbook.quests[0].monstrosVinculados[0],c.worldbook.eventos[0].monstrosVinculados[0]],sheet:s[0].id};});assert.equal(after.campaign,'Campanha de importação');assert.ok(after.links.every(id=>id===after.sheet));

 // Import just one chapter using the actual dialog, reusing an existing monster.
 const importedCampaign=await page.evaluate(()=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[1].id);
 await page.evaluate(id=>abrirCampanha(id),importedCampaign);
 await page.evaluate(async()=>{const pack={format:'RPG-Systema-chapter',version:1,sessoes:[{id:'partial_2',titulo:'Capítulo II',texto:'<h2>Ato I</h2><p><span data-rpg-ref="npc:merchant">Sephiro</span></p>',monstrosVinculados:['alias_monster']}],fichas:[{id:'alias_monster',name:'Fera de teste',type:'monster',attrs:[],combat:[]}],npcs:[{id:'merchant',nome:'Sephiro',tipo:'NPC',local:'Beliham'}]};await CampaignPartial.open(new File([JSON.stringify(pack)],'chapter.json',{type:'application/json'}));});
 await page.locator('dialog[open]').getByRole('button',{name:'Importar',exact:true}).click();
 await page.waitForFunction(id=>JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')).find(c=>c.id===id)?.sessoes.length===2,importedCampaign);await page.evaluate(()=>RPGStorage.flush());
 console.log('Partial import dialog completed');const partial=await page.evaluate(id=>{const c=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')).find(c=>c.id===id);return {sessions:c.sessoes.length,npcs:c.worldbook.npcs.length,link:c.sessoes[1].monstrosVinculados[0],sheets:JSON.parse(RPGStorage.getItem('rpg_fichas_v1')).length};},importedCampaign);assert.deepEqual(partial,{sessions:2,npcs:1,link:after.sheet,sheets:1});
 await open('ficha');
 await page.evaluate(async()=>{const f=newFichaObj('Mago de sincronização');f.id='sync_hero';f.spellSlots[0]={level:1,total:3,used:0};f.spells=[{name:'Míssil Mágico',level:1,desc:'Teste',cast:'1 ação',range:'36 m',duration:'Instantânea'}];const key='rpg_fichas_v1',all=JSON.parse(RPGStorage.getItem(key));all.push(f);await RPGStorage.setItem(key,JSON.stringify(all));});
 await open('tracker-advanced');await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);await page.evaluate(()=>{importFicha('sync_hero','player');const hero=combatants.find(x=>x.fichaId==='sync_hero');AdvancedMap.setFogAll(false);AdvancedMap.positions.set(hero.id,{col:1,row:1});AdvancedMap.drawTokens();});
 await page.locator('#mapTransmission').click();const [tv]=await Promise.all([page.waitForEvent('popup'),page.locator('#mapTv').click()]);tv.on('pageerror',e=>errors.push('TV '+e.stack));
 await tv.locator('#tvMap #mapTokens .map-token').first().waitFor();
 console.log('Local TV opened');const initialTransform=await tv.locator('#tvMap #mapTokens .map-token').first().getAttribute('transform');
 const editor=await ctx.newPage();editor.on('pageerror',e=>errors.push('Ficha '+e.stack));await editor.goto(url+'/pages/ficha.html?id=sync_hero');await editor.waitForFunction(()=>window.__rpgReady===true);await editor.waitForFunction(()=>getFicha()?.id==='sync_hero');
 await editor.evaluate(()=>{upd(f=>{f.notes='Alterado em outra aba';});return RPGStorage.flush();});
 await page.waitForFunction(()=>loadAllFichas().find(f=>f.id==='sync_hero')?.notes==='Alterado em outra aba');
 console.log('Remote sheet edit received without reloading');const cast=await page.evaluate(async()=>{const hero=combatants.find(c=>c.fichaId==='sync_hero');return AdvancedSpells.consumeResource(hero.id,{nome:'Míssil Mágico',nivel:1},1);});assert.equal(cast,true);
 await editor.waitForFunction(()=>JSON.parse(RPGStorage.getItem('rpg_fichas_v1')).find(f=>f.id==='sync_hero')?.spellSlots[0].used===1);
 await page.evaluate(()=>{const hero=combatants.find(c=>c.fichaId==='sync_hero');AdvancedMap.positions.set(hero.id,{col:3,row:2});AdvancedMap.drawTokens();});
 await tv.waitForFunction(old=>{const token=document.querySelector('#tvMap #mapTokens .map-token');return token&&token.getAttribute('transform')!==old;},initialTransform);
 assert.equal(await page.evaluate(()=>RPGStorage.blocked),false);assert.equal(await tv.isClosed(),false);assert.equal(await page.locator('#mapTv').getAttribute('aria-pressed'),'true');
 await page.evaluate(()=>{const hero=combatants.find(c=>c.fichaId==='sync_hero');return AdvancedSpells.openPicker(hero.id);});await page.locator('#spellList').getByText('1º: 2/3',{exact:true}).waitFor();await page.locator('#spellPickerClose').click();
 await editor.close();await page.locator('#mapTv').click();console.log('Partial import, cross-tab resource sync, spell picker and live TV projection passed.');
 await page.evaluate(async()=>{const hero=combatants.find(c=>c.fichaId==='sync_hero');hero.hpCur=7;round=3;AdvancedMap.setFogCell({col:0,row:0},true);AdvancedMap.drawTokens();await RPGSceneAutosave.flush();});
 await open('tracker-advanced');await page.waitForFunction(()=>window.RPGSceneAutosave?.ready);
 const recovery=await page.evaluate(()=>{const hero=combatants.find(c=>c.fichaId==='sync_hero');return {hp:hero?.hpCur,round,position:hero?AdvancedMap.positions.get(hero.id):null,used:loadAllFichas().find(f=>f.id==='sync_hero').spellSlots[0].used};});
 assert.deepEqual(recovery,{hp:7,round:3,position:{col:3,row:2},used:1});console.log('Combat autosave recovered after reopening without refunding spell slots.');


 for(const p of ['ficha','monstros','gerador','tracker','tracker-advanced','conteudo','itens','magias']){await open(p);console.log('Loaded: '+p);}
 assert.deepEqual(errors,[]);
 // Real browser write over the former 5 MB limit; leave this only in the disposable test context.
 await page.evaluate(async()=>{const v=JSON.stringify([{id:'large',notes:'x'.repeat(6*1024*1024)}]);await RPGStorage.setItem('rpg_fichas_v1',v);await RPGStorage.flush();if(RPGStorage.getItem('rpg_fichas_v1')!==v)throw Error('Large write failed');});
 await ctx.close();console.log('Browser migration, full ZIP import, references and nine page boot checks passed.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
