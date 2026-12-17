const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const assert=require('node:assert/strict');
const source=name=>readFileSync(__dirname+'/../js/'+name+'.js','utf8');
const {KEYS}=require('../js/rpg-storage.js');
const test=require('node:test');

function fixture(){
  const records=new Map(KEYS.map(k=>[k,'[{"id":"custom"}]']));
  records.set('rpg_gerador_custom_v1','{"foo":[1]}');
  const media=new Map([['avatar','img'],['avatar_full','img']]);
  const scenes=new Map([['tracker-autosave:run',{}],['scene:template',{}]]);
  const stores={rpg_records_v1:records,rpg_images_db:media,rpg_scenarios:scenes};
  const prefs=()=>{const data=new Map([['rpg_theme','light'],['rpg_scope','master'],['rpg_tracker_sidebar_width','340'],['other_app','intact']]);
    return {setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k)}};
  const controls={};
  const document={getElementById(id){return controls[id]??={value:'',open:false,showModal(){this.open=true},close(){this.open=false}}}};
  const flags={};
  const indexedDB={open(name){
    const req={},store=stores[name];assert.ok(store);
    queueMicrotask(()=>{
      if(flags.fail===name){req.error=Error('no access');req.onerror();return;}
      req.result={objectStoreNames:{contains:()=>true},close(){},transaction(){
        const tx={objectStore(){return {
          get(key){const q={result:store.get(key)};queueMicrotask(()=>q.onsuccess());return q;},
          put(v,k){store.set(k,v)},clear(){store.clear()}
        }}};
        setImmediate(()=>tx.oncomplete());return tx;
      }};req.onsuccess()
    });return req;
  }};
  class BroadcastChannel{
    constructor(name){this.name=name;this.handlers=new Set()}
    postMessage(data){if(flags.peer&&data==='probe')for(const fn of this.handlers)fn({data:'active'})}
    addEventListener(_,fn){this.handlers.add(fn)}
    removeEventListener(_,fn){this.handlers.delete(fn)}
  }
  const ctx={document,indexedDB,localStorage:prefs(),sessionStorage:prefs(),navigator:{},flags,
    TextEncoder,TextDecoder,console,addEventListener(){},dispatchEvent(){},StorageEvent:class{},CustomEvent:class{},
    BroadcastChannel,setTimeout};
  ctx.window=ctx;
  for(const name of ['rpg-storage','global-backup','settings'])runInNewContext(source(name),ctx);
  return {ctx,flags,records,media,scenes,controls};
}
test('cancel, wrong confirmation, open peer and inaccessible storage do not erase data',async()=>{
  const {ctx,flags,records,media,scenes,controls:c}=fixture();
  await ctx.RPGStorage.init();
  c.resetAccount.onclick();assert.equal(c.confirmReset.disabled,true);
  c.resetWord.value='RESET';c.resetWord.oninput();await c.confirmReset.onclick();
  c.cancelReset.onclick();assert.equal(c.resetDialog.open,false);
  const before=Array.from(records);
  flags.peer=true;await assert.rejects(ctx.RPGGlobalBackup.resetLocal(),/outras abas/);
  flags.peer=false;flags.fail='rpg_scenarios';await assert.rejects(ctx.RPGGlobalBackup.resetLocal(),/no access/);
  assert.deepEqual(Array.from(records),before);assert.equal(media.size,2);assert.equal(scenes.size,2);
});
test('full local reset preserves unrelated keys and suppresses default monster seeding',async()=>{
  const {ctx,records,media,scenes,controls:c}=fixture();
  await ctx.RPGStorage.init();c.resetAccount.onclick();
  c.resetWord.value='RESETAR';c.resetWord.oninput();assert.equal(c.confirmReset.disabled,false);
  await c.confirmReset.onclick();assert.equal(c.resetDialog.open,false);
  for(const key of KEYS){assert.equal(records.get(key),null);assert.equal(ctx.RPGStorage.getItem(key),null)}
  assert.equal(media.size,0);assert.equal(scenes.size,0);
  for(const p of [ctx.localStorage,ctx.sessionStorage]){
    assert.equal(p.getItem('other_app'),'intact');
    for(const k of ['rpg_scope','rpg_theme','rpg_tracker_sidebar_width'])assert.equal(p.getItem(k),null)
  }
  assert.ok(ctx.localStorage.getItem('rpg_bestiary_initialized_v1'));
  await ctx.RPGStorage.commit([['rpg_campanhas_v1','[{"id":"new"}]']]);
  assert.equal(JSON.parse(records.get('rpg_campanhas_v1'))[0].id,'new');
});
