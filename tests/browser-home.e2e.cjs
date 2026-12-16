const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const mime={'.html':'text/html','.js':'text/javascript','.json':'application/json','.css':'text/css','.png':'image/png','.webmanifest':'application/manifest+json'};
const server=http.createServer((req,res)=>{const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname),file=path.resolve(root,'.'+pathname);if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});try{
 const ctx=await browser.newContext({acceptDownloads:true}),page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.stack));page.on('dialog',d=>d.accept());
 await page.goto(url+'/index.html');
 await page.evaluate(()=>{localStorage.setItem('rpg_fichas_v1',JSON.stringify([{id:'m',name:'Dragão Verde',type:'monster',folder:'base',attrs:[],combat:[],habilidades:[],equipment:[],skills:[]}]));localStorage.setItem('rpg_campanhas_v1',JSON.stringify([{id:'c',nome:'Campanha Beliham',descricao:'Teste',participantes:[],sessoes:[{id:'s',titulo:'Capítulo 09',subtitulo:'Beliham',texto:'<p><strong>Original</strong></p>',monstrosVinculados:['m'],cenarios:[]}],worldbook:{npcs:[{id:'n',nome:'Sephiro',tipo:'NPC',local:'Beliham'}],quests:[],eventos:[],bestiario:['m']}}]));});
 await page.locator('#homeGlobalQuery').fill('dragao verde');await page.locator('#homeGlobalSearch button').click();
 const modal=page.locator('#globalSearchDialog');await modal.getByRole('link',{name:/Dragão Verde/}).waitFor();await modal.getByRole('button',{name:'Favoritar: Dragão Verde'}).click();await modal.getByRole('button',{name:'Fechar'}).click();
 await page.locator('#globalFavorites').getByRole('link',{name:/Dragão Verde/}).waitFor();
 await page.locator('#homeGlobalQuery').fill('Sephiro');await page.locator('#homeGlobalSearch button').click();await modal.getByRole('link',{name:/Sephiro/}).waitFor();assert.match(await modal.getByRole('link',{name:/Sephiro/}).getAttribute('href'),/id=c&npc=n/);await modal.getByRole('button',{name:'Fechar'}).click();
 await page.locator('#quickScope').click();assert.equal(await page.evaluate(()=>localStorage.getItem('rpg_scope')),'master');await page.locator('#quickScope').click();assert.equal(await page.evaluate(()=>localStorage.getItem('rpg_scope')),'player');
 await page.locator('#globalSettingsLink').click();await page.locator('#globalExport').waitFor();await page.waitForFunction(()=>window.RPGGlobalBackup);
 await page.locator('#settingTheme').selectOption('light');await page.locator('#settingPerformance').check();await page.locator('#settingMist').uncheck();assert.ok(await page.evaluate(()=>document.body.classList.contains('light')&&document.body.classList.contains('rpg-performance')));
 await page.locator('#settingsChangelog input[type=search]').fill('IndexedDB');await page.locator('#settingsChangelog .changelog-item:visible').first().waitFor();assert.match(await page.locator('#settingsChangelog .changelog-item:visible').first().innerText(),/2\.1/);
 // Backup includes binary scene maps and portraits, and refuses nonempty destinations.
 const bytes=await page.evaluate(async()=>{const blob=await RPGGlobalBackup.exportAll();return Array.from(new Uint8Array(await blob.arrayBuffer()));});
 await page.evaluate(async bytes=>{let refused=false;try{await RPGGlobalBackup.restore(new File([new Uint8Array(bytes)],'backup.zip'));}catch(e){refused=/já possui dados/.test(e.message);}if(!refused)throw Error('Nonempty profile restore was not rejected');},bytes);
 const fresh=await browser.newContext(),restore=await fresh.newPage();restore.on('pageerror',e=>errors.push(e.stack));await restore.goto(url+'/pages/configuracoes.html');await restore.waitForFunction(()=>window.RPGGlobalBackup);await restore.evaluate(async bytes=>{await RPGGlobalBackup.restore(new File([new Uint8Array(bytes)],'backup.zip'));},bytes);
 const restored=await restore.evaluate(()=>({c:JSON.parse(RPGStorage.getItem('rpg_campanhas_v1'))[0],f:JSON.parse(RPGStorage.getItem('rpg_fichas_v1'))[0],theme:localStorage.getItem('rpg_theme')}));assert.equal(restored.c.id,'c');assert.equal(restored.c.worldbook.npcs[0].id,'n');assert.equal(restored.f.id,'m');assert.equal(restored.theme,'light');
 await fresh.close();
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
 await ctx.setOffline(true);
 await page.goto(url+'/pages/campanha.html?id=c&chapter=s');await page.getByRole('heading',{name:'Campanha Beliham'}).waitFor();assert.match(await page.locator('body').innerText(),/Original/);
 await page.goto(url+'/index.html');await page.locator('#globalFavorites').getByRole('link',{name:/Dragão Verde/}).waitFor();
 await page.locator('#homeGlobalQuery').fill('míssil mágico');await page.locator('#homeGlobalSearch button').click();await page.locator('#globalSearchDialog').getByRole('link',{name:/Míssil Mágico/i}).first().waitFor({timeout:30000});
 await ctx.setOffline(false);assert.deepEqual(errors,[]);await ctx.close();console.log('Global search, favorites, quick profiles, settings, backup restore and offline navigation passed.');
 }finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});