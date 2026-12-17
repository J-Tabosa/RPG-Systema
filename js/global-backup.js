/* Full profile backups, independent of campaign-level portable backups. */
(function(root){
'use strict';
const KEYS=['rpg_fichas_v1','rpg_campanhas_v1','rpg_monstros_pastas','rpg_gerador_custom_v1','rpg_conteudo_presets_v1','rpg_catalog_items_custom_v1','rpg_catalog_spells_custom_v1','rpg_catalog_spell_schools_v1','rpg_catalog_item_categories_v1'];
const PREF=['rpg_theme','rpg_scope','rpg_home_mist_motion','rpg_performance_mode','rpg_favorites_v1','rpg_active_preset_v1','rpg_items_master_mode','rpg_bestiary_initialized_v1'];
const empty=v=>v===null||Array.isArray(v)&&!v.length||v&&typeof v==='object'&&!Array.isArray(v)&&Object.values(v).every(x=>Array.isArray(x)&&!x.length);
const safeKey=k=>typeof k==='string'&&k.length>0&&k.length<=500&&/^[a-zA-Z0-9_:.\-]+$/.test(k);
function validateManifest(m){if(m?.format!=='RPG-Systema-profile'||m.version!==1||!Array.isArray(m.records)||!Array.isArray(m.images)||!Array.isArray(m.scenes))throw Error('Use um backup geral RPG-Systema, versão 1.');
 if(m.records.length!==KEYS.length||new Set(m.records.map(r=>r.key)).size!==KEYS.length||m.records.some(r=>!KEYS.includes(r.key)||typeof r.file!=='string'))throw Error('Coleções inválidas no backup.');
 for(const list of [m.images,m.scenes])if(new Set(list.map(r=>r.key)).size!==list.length||list.some(r=>!safeKey(r.key)||typeof r.file!=='string'))throw Error('Chaves de imagens ou cenários inválidas.');
 if(m.prefs&&(!Object.keys(m.prefs).every(k=>PREF.includes(k))||Object.values(m.prefs).some(v=>typeof v!=='string'||v.length>250000)))throw Error('Preferências inválidas.');
 return m;
}
if(typeof module!=='undefined'&&module.exports){module.exports={validateManifest,KEYS,empty,safeKey};return;}
const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true}),sec=root.RPGSecurity,zip=root.RPGBackupZip;
const imageDb=['rpg_images_db','char_avatars','id'],sceneDb=['rpg_scenarios','scenes',null];
function open(spec){return new Promise((resolve,reject)=>{const r=indexedDB.open(spec[0],1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains(spec[1]))r.result.createObjectStore(spec[1],spec[2]?{keyPath:spec[2]}:undefined);};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Feche as outras abas do RPG-Systema.'));});}
async function read(spec){const d=await open(spec);try{return await new Promise((ok,no)=>{const t=d.transaction(spec[1],'readonly'),s=t.objectStore(spec[1]),rows=[],r=s.openCursor();r.onsuccess=()=>{const c=r.result;if(c){rows.push([c.key,c.value]);c.continue();}};t.oncomplete=()=>ok(rows);t.onabort=t.onerror=()=>no(t.error);});}finally{d.close();}}
async function write(spec,rows,remove=false){if(!rows.length)return;const d=await open(spec);try{await new Promise((ok,no)=>{const t=d.transaction(spec[1],'readwrite'),s=t.objectStore(spec[1]);t.oncomplete=ok;t.onabort=t.onerror=()=>no(t.error||Error('Falha ao gravar backup.'));try{for(const [k,v] of rows)if(remove)s.delete(k);else if(spec[2])s.add(v);else s.add(v,k);}catch(e){t.abort();no(e);}});}finally{d.close();}}
function json(v){return enc.encode(JSON.stringify(v));}
function parse(bytes,richText=false){if(!bytes)throw Error('Arquivo ausente no ZIP.');return sec.parse(dec.decode(bytes),{richText});}
function plain(value){return value===null?null:sec.parse(value,{richText:true});}
function sanitizeNarrative(value){for(const c of Array.isArray(value)?value:[])for(const s of Array.isArray(c.sessoes)?c.sessoes:[]){if(typeof s.texto!=='string')continue;const doc=new DOMParser().parseFromString(s.texto,'text/html');
 const allowed=new Set(['P','DIV','BR','B','STRONG','I','EM','U','S','STRIKE','SPAN','FONT','H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','HR','TABLE','THEAD','TBODY','TFOOT','TR','TH','TD','COLGROUP','COL','A','SUB','SUP','PRE','CODE']);
 for(const e of [...doc.body.querySelectorAll('*')]){if(!allowed.has(e.tagName)){if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','SVG','MATH','FORM','INPUT','BUTTON','META','LINK','IMG'].includes(e.tagName))e.remove();else e.replaceWith(...e.childNodes);continue;}
  for(const a of [...e.attributes]){const n=a.name.toLowerCase(),v=a.value;if(n==='data-rpg-ref'&&/^(npc|sheet):[a-zA-Z0-9_-]{1,160}$/.test(v))continue;if(['color','size','align','colspan','rowspan','face','class'].includes(n)&&/^[a-zA-Z0-9# ,._-]{1,100}$/.test(v))continue;if(n==='style'&&!/url\s*\(|expression\s*\(|@import|javascript:|behavior\s*:/i.test(v)){const filtered=Array.from(e.style).filter(p=>['color','background-color','font-weight','font-style','font-size','font-family','text-decoration','text-align','vertical-align','width','height','border','border-collapse','padding','margin'].includes(p)).map(p=>p+':'+e.style.getPropertyValue(p));e.setAttribute('style',filtered.join(';'));continue;}e.removeAttribute(a.name);}
 }s.texto=doc.body.innerHTML;
}}
function validateScene(s){const n=s?.settings;if(!n||!['square','hex'].includes(n.type)||!Number.isInteger(n.cols)||!Number.isInteger(n.rows)||n.cols<1||n.rows<1||n.cols>100000||n.rows>100000||!Number.isFinite(n.size)||n.size<12||n.size>160||!Number.isFinite(n.meters)||n.meters<.1||n.meters>1000||!Array.isArray(s.combatants)||!Array.isArray(s.positions)||s.combatants.length>10000)throw Error('Estado de cenário inválido.');
 if(s.combatants.some(v=>!v||!safeKey(v.id)||typeof v.name!=='string'||!['monster','player','neutral','npc','enemy','ally'].includes(v.type)))throw Error('Combatente inválido.');
 if(s.positions.some(v=>!Array.isArray(v)||v.length!==2||!safeKey(v[0])||!Number.isInteger(v[1]?.col)||!Number.isInteger(v[1]?.row)))throw Error('Posições inválidas.');
 if(s.image&&(!Number.isFinite(s.image.w)||!Number.isFinite(s.image.h)||s.image.w<=0||s.image.h<=0||s.image.w>100000||s.image.h>100000||!Number.isFinite(s.image.scale)||s.image.scale<=0||!Number.isFinite(s.image.x)||!Number.isFinite(s.image.y)))throw Error('Dimensões de mapa inválidas.');
}
async function exportAll(){
 await RPGStorage.flush();await RPGStorage.refresh();const entries=[],m={format:'RPG-Systema-profile',version:1,createdAt:new Date().toISOString(),records:[],images:[],scenes:[],prefs:{}};
 for(const k of KEYS){const file='records/'+k+'.json',value=RPGStorage.getItem(k);entries.push([file,json({value})]);m.records.push({key:k,file});}
 for(const k of PREF){const v=localStorage.getItem(k);if(v!==null)m.prefs[k]=v;}
 const images=await read(imageDb),scenes=await read(sceneDb);
 for(const [key,v] of images){if(!safeKey(key)||!sec.image(v.image))throw Error('Imagem inválida: '+key);const file='images/'+m.images.length+'.txt';entries.push([file,enc.encode(v.image)]);m.images.push({key,file});}
 for(const [key,value] of scenes){if(!safeKey(key))throw Error('Cenário inválido: '+key);const s={...value},i=m.scenes.length,r={key,file:'scenes/'+i+'.json'};validateScene(s);if(s.image){s.image={...s.image};if(s.image.blob instanceof Blob){const blob=s.image.blob;if(!/^image\/(png|jpeg|webp|gif|bmp|avif)$/i.test(blob.type)||blob.size>sec.MAX_IMAGE)throw Error('Mapa inválido: '+key);r.map='maps/'+i+'.bin';r.mime=blob.type;entries.push([r.map,new Uint8Array(await blob.arrayBuffer())]);delete s.image.blob;delete s.image.url;}else if(sec.image(s.image.url)){r.mapText='maps/'+i+'.txt';entries.push([r.mapText,enc.encode(s.image.url)]);delete s.image.url;}else throw Error('Mapa sem arquivo persistido: '+key);}entries.push([r.file,json(s)]);m.scenes.push(r);}
 entries.unshift(['manifest.json',json(m)]);return zip.pack(entries);
}
async function restore(file){
 sec.file(file,zip.LIMIT);const files=zip.unpack(new Uint8Array(await file.arrayBuffer())),m=validateManifest(parse(files.get('manifest.json'))),next=[];
 // Decode collections individually. Preserve the existing format and validate every record.
 for(const r of m.records){const raw=files.get(r.file);if(!raw)throw Error('Coleção ausente: '+r.key);const wrapper=JSON.parse(dec.decode(raw));if(wrapper.value!==null&&typeof wrapper.value!=='string')throw Error('Coleção inválida: '+r.key);
  const value=plain(wrapper.value);if(value!==null&&(r.key==='rpg_gerador_custom_v1'?typeof value!=='object'||Array.isArray(value):!Array.isArray(value)))throw Error('Coleção inválida: '+r.key);if(r.key==='rpg_campanhas_v1')sanitizeNarrative(value);next.push([r.key,value===null?null:JSON.stringify(value)]);}
 const images=m.images.map(r=>{const bytes=files.get(r.file);if(!bytes)throw Error('Retrato ausente.');const image=dec.decode(bytes);if(!sec.image(image))throw Error('Retrato inválido.');return [r.key,{id:r.key,image}];});
 const scenes=m.scenes.map(r=>{const s=parse(files.get(r.file),true);validateScene(s);if(s.image){if(r.map){const b=files.get(r.map);if(!b||b.length>sec.MAX_IMAGE||!/^image\/(png|jpeg|webp|gif|bmp|avif)$/i.test(r.mime))throw Error('Mapa inválido.');s.image.blob=new Blob([b],{type:r.mime});}else if(r.mapText){const b=files.get(r.mapText);if(!b||!sec.image(dec.decode(b)))throw Error('Mapa inválido.');s.image.url=dec.decode(b);}else throw Error('Mapa ausente.');}return [r.key,s];});
 await RPGStorage.flush();await RPGStorage.refresh();
 const previous=KEYS.map(k=>[k,RPGStorage.getItem(k)]);
 if(previous.some(([k,v])=>!empty(v===null?null:JSON.parse(v)))||(await read(imageDb)).length||(await read(sceneDb)).length)throw Error('Este perfil já possui dados. Restaure em um perfil vazio para não sobrescrever sua campanha ou fichas.');
 let img=false,sc=false;try{await write(imageDb,images);img=true;await write(sceneDb,scenes);sc=true;await RPGStorage.commit(next,previous);}
 catch(e){if(sc)await write(sceneDb,scenes,true);if(img)await write(imageDb,images,true);throw e;}
 for(const [k,v] of Object.entries(m.prefs||{}))try{localStorage.setItem(k,v);}catch(e){console.warn('Preferência não restaurada',k,e);}
}

// Clear only the stores owned by RPG Systema. Other sites may share the origin.
async function clearStore(db,name){
  await new Promise((resolve,reject)=>{
    const tx=db.transaction(name,'readwrite');
    tx.onabort=()=>reject(tx.error||Error('Falha ao limpar '+name));
    tx.oncomplete=()=>resolve();
    tx.objectStore(name).clear();
  });
}
async function resetLocal(){
  await RPGStorage.flush();
  if(RPGStorage.failedDrafts().length)throw Error('Há alterações não salvas. Resolva os avisos de gravação antes de resetar.');
  await RPGStorage.requireSingleTab();
  await RPGStorage.refresh();
  const previous=KEYS.map(key=>[key,RPGStorage.getItem(key)]);
  const keys=new Set([...KEYS,...PREF,'rpg_active_preset_id_v1','rpg_items_view','rpg_spells_view',
    'rpg_tracker_sidebar_width','rpg_room_security_audit']);
  const images=await open(imageDb);
  let scenes,started=false;
  try{
    scenes=await open(sceneDb);
    // Preflight both connections before committing the empty collections.
    if(!images.objectStoreNames.contains(imageDb[1])||!scenes.objectStoreNames.contains(sceneDb[1]))
      throw Error('Armazenamento de mídia indisponível.');
    await RPGStorage.commit(KEYS.map(key=>[key,null]),previous);
    started=true;
    // Suppress the automatic sample monsters on the next visit to the bestiary.
    for(const key of keys){
      if(key!=='rpg_bestiary_initialized_v1')localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    localStorage.setItem('rpg_bestiary_initialized_v1','reset-'+Date.now());
    await clearStore(images,imageDb[1]);
    await clearStore(scenes,sceneDb[1]);
    await RPGStorage.refresh();
    if(KEYS.some(key=>RPGStorage.getItem(key)!==null))throw Error('Outra aba gravou dados.');
  }catch(error){
    if(started)throw Error('Limpeza incompleta. Feche as outras abas e tente novamente antes de importar. '+error.message);
    throw error;
  }finally{images.close();scenes?.close();}
}
root.RPGGlobalBackup={exportAll,restore,resetLocal};
})(typeof window==='undefined'?globalThis:window);
