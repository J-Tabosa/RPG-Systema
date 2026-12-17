/* IndexedDB persistence for RPG records; legacy synchronous read facade. */
(function(root){
'use strict';
const KEYS=['rpg_fichas_v1','rpg_campanhas_v1','rpg_monstros_pastas','rpg_gerador_custom_v1','rpg_conteudo_presets_v1','rpg_catalog_items_custom_v1','rpg_catalog_spells_custom_v1','rpg_catalog_spell_schools_v1','rpg_catalog_item_categories_v1'];
function valid(k,v){if(v===null)return true;const p=JSON.parse(v);return k==='rpg_gerador_custom_v1'?p!==null&&typeof p==='object'&&!Array.isArray(p):Array.isArray(p);}
// Three-way merge: preserve unrelated edits; never guess conflicting values.
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const obj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
function conflict(path){const e=Error('Conflito no campo '+path+'. A alteração não foi gravada; confira o valor atual e tente novamente.');e.name='RPGConflict';return e;}
function changedResource(base,next,path){
 if(equal(base,next))return false;
 if(/(?:\.used|\.usesSpent|\.ouro|\.prata|\.bronze|\.platina|\.qty|\.quantidade)(?:$|[.\[])/.test(path))return true;
 if(Array.isArray(next)){const previous=Array.isArray(base)?base:[];return next.some((v,i)=>{const key=obj(v)&&['id','level','catalogId'].find(k=>v[k]!==undefined);return changedResource(key?previous.find(x=>obj(x)&&x[key]===v[key]):previous[i],v,path+'['+i+']');});}
 if(obj(next))return Object.keys(next).some(k=>changedResource(base?.[k],next[k],path+'.'+k));
 return false;
}
function mergeValue(base,local,remote,path='registro'){
 if(equal(base,local))return remote;
 if(equal(base,remote))return local;
 if(equal(local,remote)&&!changedResource(base,local,path))return local;
 if(Array.isArray(local)&&Array.isArray(remote)&&(Array.isArray(base)||base===null||base===undefined)){
  const old=base||[],all=[...old,...local,...remote];
  const key= ['id','level','catalogId'].find(k=>all.every(v=>obj(v)&&v[k]!==undefined&&v[k]!==null&&String(v[k])!=='')&&[old,local,remote].every(list=>new Set(list.map(v=>String(v[k]))).size===list.length));
  if(!key)throw conflict(path);
  const maps=[old,local,remote].map(list=>new Map(list.map(v=>[String(v[key]),v])));
  const [b,l,r]=maps,common=old.map(v=>String(v[key])).filter(k=>l.has(k)&&r.has(k)),set=new Set(common);
  const order=list=>list.map(v=>String(v[key])).filter(k=>set.has(k));
  const lo=order(local),ro=order(remote),lc=!equal(lo,common),rc=!equal(ro,common);
  if(lc&&rc&&!equal(lo,ro))throw conflict(path+'.ordem');
  const keys=[...new Set([...(lc?local:remote).map(v=>String(v[key])),...(lc?remote:local).map(v=>String(v[key])),...b.keys()])];
  return keys.map(k=>mergeValue(b.get(k),l.get(k),r.get(k),path+'['+k+']')).filter(v=>v!==undefined);
 }
 if(obj(base)&&obj(local)&&obj(remote)){
  const out={};for(const k of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)])){
   if(['__proto__','constructor','prototype'].includes(k))throw conflict(path);
   const v=mergeValue(base[k],local[k],remote[k],path+'.'+k);if(v!==undefined)out[k]=v;
  }return out;
 }
 throw conflict(path);
}
function mergeJSON(base,local,remote,key){if(base===local)return remote;if(base===remote)return local;const parse=v=>v==null?null:JSON.parse(v);const v=mergeValue(parse(base),parse(local),parse(remote),key);return v==null?null:JSON.stringify(v);}
function create({indexedDB,legacy,notify=()=>{},changed=()=>{},synced=()=>{}}){
 let db,ready=false,blocked=false,pending=0,tail=Promise.resolve(),last=tail,cache=new Map(),durable=new Map(),jobs=[],refreshRequested=false,revision=0;const failed=new Map();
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
 function rebuild(){
  const previous=cache;cache=new Map(durable);
  for(const job of jobs){if(!job.next)continue;for(const [k,v] of job.next){try{cache.set(k,mergeJSON(job.base.get(k),v,cache.get(k)??null,k));}catch(_){/* transaction will report conflict; keep committed value visible */}}}
  const keys=KEYS.filter(k=>previous.get(k)!==cache.get(k));if(keys.length)synced(keys);
 }
 function enqueue(job){
  jobs.push(job);pending++;revision++;if(job.next){const next=new Map(cache);try{for(const [k,v] of job.next)next.set(k,mergeJSON(job.base.get(k),v,next.get(k)??null,k));cache=next;}catch(_){/* actual transaction decides */}}
  let observed=null,result=null;
  const task=tail.then(async()=>{
   check();
   await transaction('readwrite',(store,set,abort)=>getAll(store,m=>{try{
    observed=m;
    if(job.expected)for(const [k,v] of job.expected)if((m.get(k)??null)!==v)throw conflict(k);
    result=job.transform?new Map(job.transform(new Map([...m].map(([k,v])=>[k,v??null])))):new Map([...job.next].map(([k,v])=>[k,mergeJSON(job.base.get(k),v,m.get(k)??null,k)]));
    for(const [k,v] of result){if(!job.keys.includes(k)||!valid(k,v))throw Error('Registro inválido: '+k);if((m.get(k)??null)!==v)store.put(v,k);}set(true);
   }catch(e){abort(e);}},job.keys));
   for(const [k,v] of observed)durable.set(k,v??null);
   for(const [k,v] of result){durable.set(k,v);if(job.next&&failed.get(k)?.value===job.next.get(k))failed.delete(k);}
   changed([...result.keys()]);
  });
  const finish=()=>{jobs=jobs.filter(v=>v!==job);pending--;rebuild();if(!pending&&refreshRequested){refreshRequested=false;void refresh().catch(notify);}};
  last=task.then(()=>{finish();},e=>{if(job.next)for(const [k,v] of job.next)failed.set(k,{value:v,base:job.base.get(k),time:Date.now(),reason:e.message});if(observed)for(const [k,v] of observed)durable.set(k,v??null);finish();notify(e);throw e;});
  last.catch(()=>{});tail=last.catch(()=>{});return last;
 }
 function commit(updates,expected=null,bases=null){
  check();const next=new Map(updates.map(([k,v])=>{if(!managed(k)||!valid(k,v))throw Error('Registro inválido: '+k);return [k,v];}));
  const base=new Map([...next].map(([k])=>[k,bases?.has(k)?bases.get(k):cache.get(k)??null]));
  const keys=[...new Set([...next.keys(),...(expected||[]).map(([k])=>k)])];
  return enqueue({next,base,keys,expected});
 }
 function mutate(keys,transform){check();if(!keys.every(managed))throw Error('Chave inválida');return enqueue({keys:[...new Set(keys)],transform});}
 function setItem(k,v){if(!managed(k))return legacy.setItem(k,String(v));return commit([[k,String(v)]]);}
 function setItemFrom(k,v,base){return commit([[k,String(v)]],null,new Map([[k,base]]));}
 function removeItem(k){if(!managed(k))return legacy.removeItem(k);return commit([[k,null]]);}
 async function flush(){await last;check();}
 async function refresh(){
  if(!ready||blocked)return;if(pending){refreshRequested=true;return;}
  const version=revision,actual=await transaction('readonly',(s,set)=>getAll(s,set));
  if(pending){refreshRequested=true;return;}if(blocked||version!==revision)return;
  durable=new Map([...actual].map(([k,v])=>[k,v??null]));rebuild();
 }

 return {init,getItem,setItem,setItemFrom,removeItem,commit,mutate,flush,refresh,mergeJSON,failedDrafts:()=>[...failed.entries()],discardDrafts:()=>failed.clear(),get pending(){return pending;},get blocked(){return blocked;}};
}
if(typeof module!=='undefined'&&module.exports){module.exports={create,KEYS,mergeValue,mergeJSON};return;}
let channel;try{channel=new BroadcastChannel('rpg_records_updates');}catch(_){}
function notify(e){console.error(e);const n=document.createElement('div');n.setAttribute('role','alert');n.style.cssText='position:fixed;bottom:16px;right:16px;max-width:420px;z-index:2147483647;background:#702b2b;color:white;padding:14px;font:14px sans-serif;border-radius:6px';n.textContent='Não foi possível salvar: '+e.message+' ';const b=document.createElement('button');b.textContent='Fechar';b.onclick=()=>n.remove();n.append(b);if(api.failedDrafts().length){const download=document.createElement('button');download.textContent='Baixar rascunho';download.onclick=()=>{const blob=new Blob([JSON.stringify({format:'RPG-Systema-recovery-draft',version:1,records:api.failedDrafts()},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='RPG-rascunho-recuperacao.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);};const discard=document.createElement('button');discard.textContent='Descartar rascunhos';discard.onclick=()=>{if(confirm('Descartar todas as alterações não gravadas desta aba?')){api.discardDrafts();n.remove();}};n.append(download,discard);}document.body.append(n);}
const api=create({indexedDB:root.indexedDB,legacy:root.localStorage,notify,synced:keys=>{root.dispatchEvent(new CustomEvent('rpg-storage-sync',{detail:{keys}}));},changed:keys=>{try{channel?.postMessage(keys);}catch(_){}}});

// Check active tabs before a local reset. A restored page must not save its old state.
const resetKey='rpg_bestiary_initialized_v1';
const resetStamp=()=>{const value=root.localStorage.getItem(resetKey);return value?.startsWith('reset-')?value:null;};
const openedAt=resetStamp();
root.addEventListener('pageshow',e=>{if(e.persisted&&openedAt!==resetStamp())root.location.reload();});
let presence;
try{presence=new BroadcastChannel('rpg-systema-profile-presence');}catch(_){}
presence?.addEventListener('message',e=>{if(e.data==='probe')presence.postMessage('active');});
api.requireSingleTab=async()=>{
  if(!presence)return;
  let active=false;
  const onReply=e=>{if(e.data==='active'||e.data==='probe')active=true;};
  presence.addEventListener('message',onReply);
  try{
    presence.postMessage('probe');
    await new Promise(resolve=>setTimeout(resolve,450));
    if(active)throw Error('Feche as outras abas e janelas do RPG Systema e tente novamente.');
  }finally{presence.removeEventListener('message',onReply);}
};
root.RPGStorage=api;
channel?.addEventListener('message',()=>api.refresh().catch(notify));
root.addEventListener('focus',()=>api.refresh().catch(notify));
root.addEventListener('beforeunload',e=>{if(api.pending||api.failedDrafts().length){e.preventDefault();e.returnValue='';}});
})(typeof window==='undefined'?globalThis:window);
