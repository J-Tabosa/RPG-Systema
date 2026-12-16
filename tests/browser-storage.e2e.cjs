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
 for(const p of ['ficha','monstros','gerador','tracker','tracker-advanced','conteudo','itens','magias']){await open(p);console.log('Loaded: '+p);}
 assert.deepEqual(errors,[]);
 // Real browser write over the former 5 MB limit; leave this only in the disposable test context.
 await page.evaluate(async()=>{const v=JSON.stringify([{id:'large',notes:'x'.repeat(6*1024*1024)}]);await RPGStorage.setItem('rpg_fichas_v1',v);await RPGStorage.flush();if(RPGStorage.getItem('rpg_fichas_v1')!==v)throw Error('Large write failed');});
 await ctx.close();console.log('Browser migration, full ZIP import, references and nine page boot checks passed.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
