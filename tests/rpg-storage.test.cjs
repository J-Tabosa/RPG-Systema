const test=require('node:test'),assert=require('node:assert/strict');
const {create,KEYS}=require('../js/rpg-storage.js');
function harness(){
 const data=new Map(),old=new Map(),errors=[];let fail=false;
 const legacy={getItem:k=>old.get(k)??null,setItem:(k,v)=>old.set(k,v),removeItem:k=>old.delete(k)};
 // Minimal transactional IndexedDB double: requests execute asynchronously; writes commit together.
 const db={objectStoreNames:{contains:()=>true},transaction(){
  const staged=new Map(data);let aborted=false,queued=0;
  const t={objectStore(){return {get(k){const r={};queued++;queueMicrotask(()=>{if(aborted)return;r.result=staged.get(k);r.onsuccess?.();queued--;});return r;},put(v,k){staged.set(k,v);}};},abort(){aborted=true;queueMicrotask(()=>t.onabort?.());}};
  setImmediate(()=>{if(aborted)return;if(fail){t.error=Error('QuotaExceededError');t.onabort?.();return;}assert.equal(queued,0);data.clear();for(const [k,v] of staged)data.set(k,v);t.oncomplete?.();});return t;
 },close(){}};
 const indexedDB={open(){const r={result:db};queueMicrotask(()=>r.onsuccess());return r;}};
 const make=()=>create({indexedDB,legacy,notify:e=>errors.push(e.message)});
 return {data,old,legacy,errors,make,fail(v){fail=v;}};
}
const [sheets,campaigns,folders]=KEYS;
test('migrates all legacy records intact and removes only committed copies',async()=>{
 const h=harness();const a=JSON.stringify([{id:'player',hp:10}]);h.old.set(sheets,a);h.old.set(campaigns,'[{"id":"camp"}]');h.old.set('rpg_theme','dark');const api=h.make();await api.init();assert.equal(api.getItem(sheets),a);assert.equal(h.old.has(sheets),false);assert.equal(h.old.has(campaigns),false);assert.equal(h.old.get('rpg_theme'),'dark');await api.setItem(sheets,'[{"id":"player","hp":11}]');const other=h.make();await other.init();assert.equal(JSON.parse(other.getItem(sheets))[0].hp,11);
});
test('failed migration preserves original legacy records',async()=>{const h=harness();h.old.set(sheets,'[{"id":"p"}]');h.fail(true);await assert.rejects(h.make().init(),/Quota/);assert.equal(h.old.get(sheets),'[{"id":"p"}]');assert.equal(h.data.size,0);});
test('atomic save handles oversized campaign and sheets without localStorage',async()=>{const h=harness(),api=h.make();await api.init();const a=JSON.stringify([{id:'p',notes:'x'.repeat(6*1024*1024)}]),b='[{"id":"c","worldbook":{"quests":[],"eventos":[]}}]';await api.commit([[sheets,a],[campaigns,b],[folders,'[]']]);assert.equal(h.data.get(sheets),a);assert.equal(h.data.get(campaigns),b);assert.equal(h.old.size,0);});
test('failed multi-key transaction leaves durable records untouched',async()=>{const h=harness(),api=h.make();await api.init();await api.commit([[sheets,'[]'],[campaigns,'[]']]);h.fail(true);await assert.rejects(api.commit([[sheets,'[1]'],[campaigns,'[2]']]),/Quota/);await assert.rejects(api.flush());assert.equal(api.getItem(sheets),'[]');assert.equal(h.data.get(campaigns),'[]');assert.ok(api.blocked);});
test('second tab cannot overwrite newer data',async()=>{const h=harness(),a=h.make();await a.init();await a.setItem(sheets,'[]');const b=h.make();await b.init();await a.setItem(sheets,'[1]');await assert.rejects(b.setItem(sheets,'[2]'),/outra aba/);assert.equal(h.data.get(sheets),'[1]');});
test('queued saves retain order; migrated deletion cannot resurrect legacy data',async()=>{const h=harness(),a=h.make();await a.init();const x=a.setItem(sheets,'[1]'),y=a.setItem(sheets,'[2]');await Promise.all([x,y]);await a.flush();assert.equal(h.data.get(sheets),'[2]');await a.removeItem(sheets);h.old.set(sheets,'[1]');const b=h.make();await b.init();assert.equal(b.getItem(sheets),null);});

test('custom content objects and spell catalogs migrate without losing fields',async()=>{
 const h=harness();h.old.set('rpg_gerador_custom_v1','{"racas":["Elfo"]}');h.old.set('rpg_catalog_spells_custom_v1','[{"id":"spell"}]');const a=h.make();await a.init();assert.equal(a.getItem('rpg_gerador_custom_v1'),'{"racas":["Elfo"]}');assert.equal(h.old.has('rpg_catalog_spells_custom_v1'),false);await a.setItem('rpg_catalog_spells_custom_v1','[{"id":"new"}]');assert.equal(h.data.get('rpg_catalog_spells_custom_v1'),'[{"id":"new"}]');});
