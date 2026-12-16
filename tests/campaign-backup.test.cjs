const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const {pack,unpack,crc}=require('../js/campaign-backup-zip.js');
const {refs,sheetReferences,remap,validateState}=require('../js/campaign-backup.js');
const sec=require('../js/security.js'),atlas=require('../js/campaign-atlas.js'),people=require('../js/campaign-people.js');
const enc=new TextEncoder(),dec=new TextDecoder();
const png='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
const c={id:'camp',nome:'Sangue Negro',participantes:['p'],sessoes:[{id:'s',titulo:'Capítulo',texto:'<p>História</p>',monstrosVinculados:['m'],cenarios:[{id:'scene',nome:'Batalha'}]}],worldbook:{quests:[{id:'q',nome:'Quest'}],diario:[{id:'d',nome:'Diário'}],atlasNodes:[{id:'loc',nome:'Savana',x:0,y:0,pontosInteresse:[{id:'poi',nome:'Cabana',descricao:'Rio'}]},{id:'loc2',nome:'Vila',x:310,y:0}],atlasLinks:[{id:'edge',from:'loc',to:'loc2',tempo:'2 dias'}],bestiario:['b'],npcs:[{id:'group',nome:'Culto',tipo:'Organização',leaderType:'sheet',leaderId:'p',localId:'loc'},{id:'npc',nome:'NPC',tipo:'NPC',groupId:'group',fichaId:'n',localId:'loc'}]}};
function state(hp=9){return {settings:{type:'square',cols:16,rows:12,size:48,meters:1.5,zoom:1},combatants:[{id:'token',name:'Bandido',type:'monster',fichaId:'x',hpCur:hp}],positions:[['token',{col:1,row:1}]],terrain:['1,1'],fog:['2,2'],manualAreas:[],image:{w:1,h:1,x:0,y:0,scale:1,blob:new Blob([Buffer.from(png.split(',')[1],'base64')],{type:'image/png'})}};}
test('ZIP codec roundtrips binary and UTF-8, verifies CRC and rejects corruption',async()=>{
 assert.equal(crc(enc.encode('123456789')),0xcbf43926);
 const b=new Uint8Array(await pack([['manifest.json',enc.encode('Sangue Negro — São')],['maps/0.bin',Uint8Array.of(0,255,12)]]).arrayBuffer());
 const entries=unpack(b);assert.equal(dec.decode(entries.get('manifest.json')),'Sangue Negro — São');assert.deepEqual([...entries.get('maps/0.bin')],[0,255,12]);
 b[30+'manifest.json'.length]^=1;assert.throws(()=>unpack(b),/corrompido/);
 assert.throws(()=>pack([['../bad.txt',Uint8Array.of(1)]]));assert.throws(()=>pack([['a.txt',Uint8Array.of(1)],['a.txt',Uint8Array.of(2)]]));
});
test('reference collection covers participants, chapter threats, bestiary, NPCs, leaders and combatants',()=>assert.deepEqual(refs(c,[state()]).sort(),['b','m','n','p','x']));
test('missing sheet details identify linked records and both scenario states',()=>{
 const campaign=structuredClone(c);
 campaign.sessoes[0].texto='<p><span data-rpg-ref="sheet:n">Velária</span> e <span data-rpg-ref="sheet:n">a vendedora</span>.</p>';
 const sources=sheetReferences(campaign,[{id:'scene',mode:'template',state:state()},{id:'scene',mode:'run',state:state(3)}]);
 const labels=id=>sources.get(id).map(source=>source.label);
 assert.deepEqual(labels('p'),['Participantes da campanha','Líder do grupo “Culto”']);
 assert.deepEqual(labels('m'),['Ameaça na sessão “Capítulo”']);
 assert.deepEqual(labels('b'),['Bestiário da campanha']);
 assert.deepEqual(labels('n'),['Vínculo no texto da sessão “Capítulo”','NPC “NPC”']);
 assert.deepEqual(labels('x'),['Combatente “Bandido” no cenário “Batalha” da sessão “Capítulo” (preparação)','Combatente “Bandido” no cenário “Batalha” da sessão “Capítulo” (em jogo)']);
});
test('import remaps sheet and scene links while preserving atlas, NPC and group relations',()=>{
 const states=[{id:'scene',state:state()}],ids=new Map(refs(c,[state()]).map(x=>[x,'new_'+x]));let i=0;
 const r=remap(c,states,ids,()=> 'id'+(++i));assert.equal(r.campaign.participantes[0],'new_p');assert.equal(r.campaign.sessoes[0].monstrosVinculados[0],'new_m');assert.equal(r.campaign.worldbook.bestiario[0],'new_b');assert.equal(r.campaign.worldbook.npcs[0].leaderId,'new_p');assert.equal(r.campaign.worldbook.npcs[1].fichaId,'new_n');assert.equal(states[0].state.combatants[0].fichaId,'new_x');assert.equal(r.campaign.worldbook.npcs[1].groupId,'group');assert.deepEqual(r.campaign.worldbook.atlasLinks,c.worldbook.atlasLinks);assert.equal(r.sceneIds.get('scene'),r.campaign.sessoes[0].cenarios[0].id);assert.equal(c.participantes[0],'p');assert.throws(()=>validateState({settings:{}}));
});
function harness(){
 const clone=x=>structuredClone(x),sheets=['p','m','b','n','x'].map(id=>({id,name:id,type:['m','b','x'].includes(id)?'monster':id==='p'?'player':'neutral',folder:'base',hp:17,spells:[]}));
 const storage=new Map([['rpg_fichas_v1',JSON.stringify(sheets)],['rpg_campanhas_v1',JSON.stringify([c])],['rpg_monstros_pastas',JSON.stringify([{id:'base',nome:'Base'}])]]);
 const images=new Map([[c.id,{id:c.id,image:png}],...['p','m','b','n','x','m_full',atlas.imageKey('camp','loc'),atlas.poiImageKey('camp','loc','poi'),people.photoKey('camp','npc'),people.photoKey('camp','group')].map(id=>[id,{id,image:png}])]),scenes=new Map([['scene:template',state(9)],['scene:run',state(3)]]);
 const alerts=[],toasts=[];let exported,failKey=null,reuseExisting=false;
 function database(map,isImages){return {close(){},transaction(){let aborted=false;const t={objectStore(){return {get(key){return {result:map.has(key)?clone(map.get(key)):undefined};},add(value,key){key=isImages?value.id:key;if(map.has(key))throw Error('duplicate');map.set(key,clone(value));},delete(key){map.delete(key);}};},abort(){aborted=true;t.onabort?.();}};setImmediate(()=>{if(!aborted)t.oncomplete?.();});return t;}};}
 const blobs=new Map();let u=0;
 const ctx={Blob,TextEncoder,TextDecoder,Uint8Array,DataView,Map,Set,crypto:{randomUUID:()=>crypto.randomUUID()},console:{error(){}},alert:x=>alerts.push(x),toast:x=>toasts.push(x),confirm:message=>message.startsWith('Encontradas ')?reuseExisting:true,setTimeout:()=>{},URL:{createObjectURL(b){const key='blob:'+(++u);blobs.set(key,b);return key;},revokeObjectURL(key){blobs.delete(key);}},Image:class{set src(v){this.naturalWidth=1;this.naturalHeight=1;queueMicrotask(()=>this.onload());}},document:{body:{append(){}},createElement(){return {click(){exported=blobs.get(this.href);},remove(){}};}},indexedDB:{open(){const r={result:database(scenes,false)};queueMicrotask(()=>r.onsuccess());return r;}},openImagesDB:async()=>database(images,true),STORE_NAME:'char_avatars',SK_FICHAS:'rpg_fichas_v1',SK_CAMPO_CAMPANHAS:'rpg_campanhas_v1',campanhas:[clone(c)],limparHTMLColado:x=>x,renderHubCampanhas(){},localStorage:{getItem:k=>storage.get(k)??null,setItem(k,v){if(k===failKey)throw Error('QuotaExceededError');storage.set(k,v);},removeItem:k=>storage.delete(k)},RPGSecurity:sec,RPGBackupZip:{pack,unpack,LIMIT:512*1024*1024},CampaignAtlas:atlas,CampaignPeople:people};
 ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(require.resolve('../js/campaign-backup.js'),'utf8'),ctx);
 return {ctx,storage,images,scenes,alerts,toasts,get exported(){return exported;},fail(k){failKey=k;},reuse(){reuseExisting=true;}};
}
test('full export and import restores campaign, photos, all sheets and prepared/live states without overwriting existing data',async()=>{
 const h=harness();await h.ctx.CampaignBackup.exportComplete(c);assert.deepEqual(h.alerts,[]);assert.ok(h.exported);
 const manifest=JSON.parse(dec.decode(unpack(new Uint8Array(await h.exported.arrayBuffer())).get('manifest.json')));assert.equal(manifest.sheets.length,5);assert.equal(manifest.scenes.length,2);assert.equal(manifest.photos.length,11);
 await h.ctx.CampaignBackup.importComplete(h.exported);assert.deepEqual(h.alerts,[]);
 const [original,restored]=JSON.parse(h.storage.get('rpg_campanhas_v1'));assert.deepEqual(original,c);assert.notEqual(restored.id,c.id);assert.deepEqual(restored.worldbook.atlasLinks,c.worldbook.atlasLinks);assert.equal(restored.worldbook.npcs[1].groupId,'group');assert.equal(restored.worldbook.quests[0].nome,'Quest');assert.equal(restored.worldbook.diario[0].nome,'Diário');assert.equal(restored.sessoes[0].texto,c.sessoes[0].texto);
 const all=JSON.parse(h.storage.get('rpg_fichas_v1'));assert.equal(all.length,10);assert.ok(all.find(f=>f.id===restored.participantes[0]));assert.ok(all.find(f=>f.id===restored.worldbook.npcs[1].fichaId));
 const id=restored.sessoes[0].cenarios[0].id;assert.equal(h.scenes.get(id+':template').combatants[0].hpCur,9);assert.equal(h.scenes.get(id+':run').combatants[0].hpCur,3);assert.ok(h.scenes.get(id+':run').image.blob instanceof Blob);assert.equal(h.scenes.get('scene:run').combatants[0].fichaId,'x');assert.ok(all.find(f=>f.id===h.scenes.get(id+':run').combatants[0].fichaId));
 assert.equal(h.images.get(atlas.poiImageKey(restored.id,'loc','poi')).image,png);assert.equal(h.images.get(people.photoKey(restored.id,'npc')).image,png);assert.equal(h.images.get(restored.participantes[0]).image,png);
});
test('quota failure rolls back imported photos, scenarios and existing localStorage',async()=>{
 const h=harness();await h.ctx.CampaignBackup.exportComplete(c);const before=[...h.storage],images=h.images.size,scenes=h.scenes.size;h.fail('rpg_campanhas_v1');await h.ctx.CampaignBackup.importComplete(h.exported);assert.match(h.alerts.at(-1),/QuotaExceededError/);assert.deepEqual([...h.storage],before);assert.equal(h.images.size,images);assert.equal(h.scenes.size,scenes);
});

test('reuse mode preserves existing sheets, portraits and references without duplicating them',async()=>{
 const h=harness();await h.ctx.CampaignBackup.exportComplete(c);h.reuse();const original=h.storage.get('rpg_fichas_v1');h.fail('rpg_fichas_v1');
 await h.ctx.CampaignBackup.importComplete(h.exported);assert.deepEqual(h.alerts,[]);assert.equal(h.storage.get('rpg_fichas_v1'),original);
 const [before,restored]=JSON.parse(h.storage.get('rpg_campanhas_v1'));assert.deepEqual(before,c);assert.notEqual(restored.id,c.id);assert.equal(restored.participantes[0],'p');assert.equal(restored.worldbook.npcs[1].fichaId,'n');assert.equal(restored.sessoes[0].monstrosVinculados[0],'m');
 const id=restored.sessoes[0].cenarios[0].id;assert.equal(h.scenes.get(id+':run').combatants[0].fichaId,'x');assert.equal(h.images.get('p').image,png);assert.equal(h.images.get(people.photoKey(restored.id,'npc')).image,png);
});
test('reuse mode imports only missing sheets and preserves local character progress',async()=>{
 const h=harness();await h.ctx.CampaignBackup.exportComplete(c);h.reuse();
 const existing=JSON.parse(h.storage.get('rpg_fichas_v1')).filter(f=>f.id!=='m');existing.find(f=>f.id==='p').hp=99;h.storage.set('rpg_fichas_v1',JSON.stringify(existing));
 await h.ctx.CampaignBackup.importComplete(h.exported);assert.deepEqual(h.alerts,[]);
 const all=JSON.parse(h.storage.get('rpg_fichas_v1')),restored=JSON.parse(h.storage.get('rpg_campanhas_v1'))[1];assert.equal(all.length,5);assert.equal(all.find(f=>f.id==='p').hp,99);assert.notEqual(restored.sessoes[0].monstrosVinculados[0],'m');assert.ok(all.find(f=>f.id===restored.sessoes[0].monstrosVinculados[0]));
});

test('full campaign import uses one database commit for sheets, folders and campaign',async()=>{
 const h=harness();await h.ctx.CampaignBackup.exportComplete(c);
 const calls=[];h.ctx.RPGStorage={getItem:k=>h.storage.get(k)??null,commit:async(updates,expected)=>{for(const [k,v] of expected)assert.equal(h.storage.get(k)??null,v);calls.push(updates.map(x=>x[0]));for(const [k,v] of updates)h.storage.set(k,v);}};
 await h.ctx.CampaignBackup.importComplete(h.exported);assert.deepEqual(h.alerts,[]);assert.equal(calls.length,1);assert.equal(calls[0].length,3);assert.equal(JSON.parse(h.storage.get('rpg_fichas_v1')).length,10);assert.equal(JSON.parse(h.storage.get('rpg_campanhas_v1')).length,2);
});
test('failed IndexedDB import rolls back photos and scenes',async()=>{
 const h=harness();await h.ctx.CampaignBackup.exportComplete(c);const before=[...h.storage],images=h.images.size,scenes=h.scenes.size;
 h.ctx.RPGStorage={getItem:k=>h.storage.get(k)??null,commit:async()=>{throw Error('IndexedDB transaction failed');}};
 await h.ctx.CampaignBackup.importComplete(h.exported);assert.match(h.alerts.at(-1),/IndexedDB transaction failed/);assert.deepEqual([...h.storage],before);assert.equal(h.images.size,images);assert.equal(h.scenes.size,scenes);
});
