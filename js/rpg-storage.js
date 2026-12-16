/* IndexedDB persistence for RPG records; legacy synchronous read facade. */
(function(root){
'use strict';
const KEYS=['rpg_fichas_v1','rpg_campanhas_v1','rpg_monstros_pastas','rpg_gerador_custom_v1','rpg_conteudo_presets_v1','rpg_catalog_items_custom_v1','rpg_catalog_spells_custom_v1','rpg_catalog_spell_schools_v1','rpg_catalog_item_categories_v1'];
function valid(k,v){if(v===null)return true;const p=JSON.parse(v);return k==='rpg_gerador_custom_v1'?p!==null&&typeof p==='object'&&!Array.isArray(p):Array.isArray(p);}
function create({indexedDB,legacy,notify=()=>{},changed=()=>{}}){
 let db,ready=false,blocked=false,pending=0,tail=Promise.resolve(),cache=new Map(),durable=new Map();
 const managed=k=>KEYS.includes(k);
 function transaction(mode,work){
  return new Promise((resolve,reject)=>{
   const t=db.transaction('records',mode),s=t.objectStore('records');let result,reason;
   t.oncomplete=()=>resolve(result);t.onabort=t.onerror=()=>reject(reason||t.error||Error('Falha no IndexedDB.'));
   const abort=e=>{reason=e;try{t.abort();}catch(_){reject(e);}};
   try{work(s,v=>{result=v;},abort);}catch(e){abort(e);}
  });
 }
 function getAll(s,done,keys=KEYS){const m=new Map();let left=keys.length;if(!left){done(m);return;}for(const k of keys){const r=s.get(k);r.onsuccess=()=>{m.set(k,r.result);if(!--left)done(m);};}}
 async function init(){
  if(ready)return;
  db=await new Promise((resolve,reject)=>{const r=indexedDB.open('rpg_records_v1',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('records'))r.result.createObjectStore('records');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error||Error('IndexedDB indisponível.'));r.onblocked=()=>reject(Error('Feche as outras abas do RPG-Systema e tente novamente.'));});
  db.onversionchange=()=>{blocked=true;db.close();notify(Error('Banco atualizado em outra aba. Recarregue a página.'));};
  const previous=new Map(KEYS.map(k=>[k,legacy.getItem(k)]));
  const migrated=await transaction('readwrite',(s,set,abort)=>getAll(s,m=>{try{for(const k of KEYS){if(m.get(k)!==undefined)continue;const v=previous.get(k);if(!valid(k,v))throw Error('Dados antigos inválidos: '+k);s.put(v,k);m.set(k,v);}set(m);}catch(e){abort(e);}}));
  durable=new Map(migrated);cache=new Map(migrated);ready=true;
  // Remove only the exact legacy copy after a successful durable transaction.
  for(const k of KEYS){const old=legacy.getItem(k);if(old!==null&&old===migrated.get(k))try{legacy.removeItem(k);}catch(_){}else if(old!==null&&old!==migrated.get(k)){console.warn('Cópia local antiga divergente preservada: '+k);}}
 }
 function check(){if(!ready)throw Error('Armazenamento ainda não inicializado.');if(blocked)throw Error('Armazenamento bloqueado após falha. Recarregue a página antes de continuar.');}
 function getItem(k){if(!managed(k))return legacy.getItem(k);if(!ready)throw Error('Armazenamento ainda não inicializado.');return cache.get(k)??null;}
 function commit(updates,expected=null){
  check();const next=new Map(updates.map(([k,v])=>{if(!managed(k))throw Error('Chave não gerenciada: '+k);if(!valid(k,v))throw Error('Registro inválido: '+k);return [k,v];}));
  const before=new Map([...next].map(([k])=>[k,cache.get(k)??null]));
  if(expected)for(const [k,v] of expected)if(getItem(k)!==v)throw Error('Os dados mudaram. Atualize a página.');
  for(const [k,v] of next)cache.set(k,v);
  pending++;
  const task=tail.then(async()=>{
   check();
   await transaction('readwrite',(s,set,abort)=>getAll(s,m=>{try{for(const [k,v] of before)if((m.get(k)??null)!==v)throw Error('Os dados foram alterados em outra aba. Recarregue para evitar sobrescrever alterações.');for(const [k,v] of next)s.put(v,k);set(true);}catch(e){abort(e);}},[...before.keys()]));
   for(const [k,v] of next)durable.set(k,v);changed([...next.keys()]);
  });
  tail=task.catch(e=>{if(!blocked){blocked=true;cache=new Map(durable);notify(e);}throw e;});
  tail.catch(()=>{});task.then(()=>pending--,()=>pending--);
  return task;
 }
 function setItem(k,v){if(!managed(k))return legacy.setItem(k,String(v));return commit([[k,String(v)]]);}
 function removeItem(k){if(!managed(k))return legacy.removeItem(k);return commit([[k,null]]);}
 async function flush(){await tail;check();}
 async function refresh(){
  if(!ready||blocked||pending)return;
  const actual=await transaction('readonly',(s,set)=>getAll(s,set));
  if(pending||blocked)return;
  const keys=KEYS.filter(k=>actual.get(k)!==cache.get(k));
  // Existing editors hold mutable snapshots; never silently overwrite another tab.
  if(keys.length){blocked=true;notify(Error('Dados alterados em outra aba. Recarregue esta página antes de editar novamente.'));}
 }
 return {init,getItem,setItem,removeItem,commit,flush,refresh,get pending(){return pending;},get blocked(){return blocked;}};
}
if(typeof module!=='undefined'&&module.exports){module.exports={create,KEYS};return;}
let channel;try{channel=new BroadcastChannel('rpg_records_updates');}catch(_){}
function notify(e){console.error(e);const n=document.createElement('div');n.setAttribute('role','alert');n.style.cssText='position:fixed;top:0;left:0;right:0;z-index:2147483647;background:#702b2b;color:white;padding:14px;font:16px sans-serif;text-align:center';n.textContent='Alteração não salva ou dados atualizados em outra aba: '+e.message+' ';const b=document.createElement('button');b.textContent='Recarregar';b.onclick=()=>location.reload();n.append(b);document.body.append(n);alert(n.textContent);}
const api=create({indexedDB:root.indexedDB,legacy:root.localStorage,notify,changed:keys=>{try{channel?.postMessage(keys);}catch(_){}}});
root.RPGStorage=api;
channel?.addEventListener('message',()=>api.refresh().catch(notify));
root.addEventListener('focus',()=>api.refresh().catch(notify));
root.addEventListener('beforeunload',e=>{if(api.pending){e.preventDefault();e.returnValue='';}});
})(typeof window==='undefined'?globalThis:window);
