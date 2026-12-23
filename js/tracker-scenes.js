/* Cenários salvos e recuperação do combate têm ciclos de vida independentes. */
(function(){
'use strict';
const map=window.AdvancedMap;if(!map)return;
const el=id=>document.getElementById(id),query=new URLSearchParams(location.search);
if(typeof map.snapshot!=='function'||typeof map.setFogCell!=='function'){alert('Arquivos do mapa desatualizados. Atualize a página.');return;}
const openDB=()=>new Promise((resolve,reject)=>{
 const request=indexedDB.open('rpg_scenarios',1);
 request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains('scenes'))request.result.createObjectStore('scenes');};
 request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});
async function access(mode,callback){
 const db=await openDB();
 try{return await new Promise((resolve,reject)=>{
   const tx=db.transaction('scenes',mode),scenes=tx.objectStore('scenes');
   let result;
   tx.oncomplete=()=>resolve(result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('Não foi possível acessar os cenários.'));
   callback(scenes,value=>{result=value;});
 });}finally{db.close();}
}
function read(key){return access('readonly',(scenes,result)=>{const request=scenes.get(key);request.onsuccess=()=>result(request.result);});}
function write(entries,expected){
 return access('readwrite',(scenes,result)=>{
   function apply(){for(const [key,state] of entries)scenes.put(state,key);result(true);}
   if(!expected){apply();return;}
   const request=scenes.get(expected.key);
   request.onsuccess=()=>{
     if((request.result?.runToken??null)!==expected.token){result(false);return;}
     apply();
   };
 });
}

const freeKey='tracker-autosave:run',runKey=id=>id?id+':run':freeKey,templateKey=id=>id+':template';
let id=query.get('scene'),mode=query.get('mode')==='prepare'?'prepare':'run';
let ready=false,busy=false,dirty=false,timer=null,writing=null,revision=0,lastSignature='',lastImages=[],runToken=null,stale=false;
const autosaveKey=()=>mode==='run'?runKey(id):null;
const signature=state=>JSON.stringify(state,(key,value)=>key==='blob'?undefined:value);
const images=state=>[state.image?.blob,...(state.phases||[]).map(slot=>slot.layout?.image?.blob)];
const sameImages=(a,b)=>a.length===b.length&&a.every((value,index)=>value===b[index]);
const freshRun=state=>({...state,runToken:crypto.randomUUID(),resumeAvailable:false});
const resumable=state=>!!state&&state.resumeAvailable!==false;
const picker=el('scenePicker'),list=el('scenePickerList'),header=el('sceneFolder');
const clear=el('fogClear');if(clear)clear.onclick=()=>{if(confirm('Limpar toda a FOG?'))map.setFogAll(false);};
function make(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function button(label,fn,cls='btn sm'){const b=make('button',label,cls);b.type='button';b.onclick=fn;return b;}
const bar=make('div','','modal-actions');
bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;padding:6px';
el('mapViewport').before(bar);
const status=make('span','Carregando cenário…','worldbook-muted');status.setAttribute('role','status');status.style.cssText='font-size:11px;align-self:center;color:var(--muted)';
const save=button('Salvar cenário',saveTemplate);
const back=button('Voltar à campanha',async()=>{
 if(!await leaveCurrent())return;
 dirty=false;
 window.location.href='campanha.html';
});
const phaseBar=el('mapPhases'),phaseList=el('phaseList'),carry=el('phaseCarry');
let imageLoading=false;
function lockPhaseTools(){
 phaseBar.inert=busy||!ready||imageLoading;
 save.disabled=phaseBar.inert;
}
window.addEventListener('advanced-image-loading',e=>{
 imageLoading=e.detail;lockPhaseTools();
});
window.addEventListener('advanced-map-image',schedule);
function phaseName(index,name){
 return 'Fase '+(index+1)+(name?' · '+name:'');
}
function renderPhases(){
 const names=map.phaseNames;
 phaseList.replaceChildren();
 names.forEach((name,index)=>{
   const label=phaseName(index,name);
   const item=button('',()=>changeMap(()=>map.changePhase(index,carry.checked)));
   item.append(make('span',label));item.title=label;
   item.setAttribute('aria-pressed',String(index===map.phaseIndex));
   phaseList.append(item);
 });
 el('phaseRemove').disabled=names.length<2;
 el('phaseCarryLabel').hidden=names.length<2;
 if(names.length<2)carry.checked=false;
 const active=phaseList.children[map.phaseIndex];
 if(active.offsetLeft<phaseList.scrollLeft||active.offsetLeft+active.offsetWidth>phaseList.scrollLeft+phaseList.clientWidth)
   phaseList.scrollLeft=active.offsetLeft-(phaseList.clientWidth-active.offsetWidth)/2;
 lockPhaseTools();
}
function changeMap(action){
 if(!ready||busy||imageLoading)return;
 try{action();renderPhases();schedule();}
 catch(err){alert('Não foi possível alterar a fase. '+err.message);}
}
el('phaseAdd').onclick=()=>changeMap(()=>map.addPhase());
el('phaseImage').onclick=()=>el('phaseFile').click();
el('phaseRename').onclick=async()=>{
 const name=await RPGDialog.prompt('Nome da fase (até 48 caracteres)',map.phaseNames[map.phaseIndex]);
 if(name!==null)changeMap(()=>map.renamePhase(name));
};
el('phaseRemove').onclick=async()=>{
 const names=map.phaseNames,i=map.phaseIndex;
 const count=combatants.filter(c=>c.phaseOwner!=='all').length;
 const warning=count?' Combatentes exclusivos desta fase que serão removidos: '+count+'.':'';
 if(names.length>1&&await RPGDialog.confirm('Excluir '+phaseName(i,names[i])+' com seu mapa e posições?'+warning+' Os fixados serão mantidos.'))
   changeMap(()=>map.removePhase());
};
function updateBar(){
 renderPhases();
 bar.replaceChildren();
 lockPhaseTools();
 if(id)bar.append(make('strong',mode==='prepare'?'Preparação de cenário':'Combate do cenário'),save,back);
 bar.append(status);
 const text=el('advancedResetMessage');
 if(text)text.textContent=id
   ?'Restaurar o mapa, os combatentes e a rodada da última versão salva deste cenário?'
   :'Limpar os combatentes e o histórico do combate atual?';
}
function baseline(state,message){
 dirty=false;stale=false;
 lastSignature=signature(state);lastImages=images(state);
 save.textContent=mode==='prepare'?'Salvar cenário':'Salvar estado no cenário';
 status.textContent=message;
}
function stopTimer(){if(timer!==null){clearTimeout(timer);timer=null;}}
function mapState(state,targetMode,fromTemplate){
 carry.checked=false;
 resetCombat();
 map.setPreparation(targetMode==='prepare');
 if(state){
   const combatState={...state.combatState};
   if(targetMode==='prepare')combatState.override=true;
   else if(fromTemplate&&combatState.override===undefined)combatState.override=false;
   map.restore({...state,combatState});
 }
 if(targetMode==='prepare'){
   const placement=el('freePlacement');
   placement.checked=true;placement.dispatchEvent(new Event('change'));
 }
}
function setUrl(){
 const url=new URL(location.href);
 if(id)url.searchParams.set('scene',id);
 else url.searchParams.delete('scene');
 url.searchParams.set('mode',mode);url.searchParams.delete('start');
 history.replaceState(null,'',url);
}

async function saveTemplate(){
 if(busy||!ready||!id||imageLoading)return;
 if(mode==='run'&&!await RPGDialog.confirm('Salvar o estado atual como a nova referência deste cenário? O próximo reset voltará a este ponto.'))return;
 if(busy)return;
 busy=true;lockPhaseTools();save.textContent='Salvando…';stopTimer();
 let savedState;
 try{
   if(writing)await writing;
   const state=await map.snapshot();
   if(mode==='prepare'){
     const preset={...map.startAtFirst(state),combatState:{...state.combatState,override:false}};
     await write([[templateKey(id),preset]]);
   }else{
     const checkpoint=freshRun(state);
     const committed=await write([[templateKey(id),state],[runKey(id),checkpoint]],{key:runKey(id),token:runToken});
     if(!committed)throw Error('O combate mudou em outra aba. Reabra o cenário antes de salvar.');
     runToken=checkpoint.runToken;
   }
   baseline(state,'✓ Cenário salvo');
   savedState=state;
 }catch(error){
   status.textContent='Falha ao salvar o cenário.';
   alert('Não foi possível salvar o cenário. '+error.message);
 }finally{
   save.textContent=mode==='prepare'?'Salvar cenário':'Salvar estado no cenário';
   busy=false;lockPhaseTools();
 }
 if(savedState){
   const latest=await map.snapshot();
   if(signature(latest)!==signature(savedState)||!sameImages(images(latest),images(savedState)))schedule();
 }
}
async function leaveCurrent(){
 if(!ready)return true;
 if(mode==='run')await flushAutosave();
 if(!dirty)return true;
 return RPGDialog.confirm(mode==='prepare'
   ?'Sair da preparação e descartar as alterações desde o último salvamento do cenário?'
   :'Sair desta aba mesmo sem conseguir salvar a retomada do combate?');
}
function chooseRecovery(){
 return new Promise(resolve=>{
   const d=make('dialog','','advanced-dialog'),h=make('h3','Jogar cenário');
   d.setAttribute('aria-label','Jogar cenário');
   const actions=make('div','','modal-actions');
   actions.append(button('Jogar do cenário salvo',()=>d.close('saved')),button('Continuar combate',()=>d.close('resume'),'btn sm primary'));
   d.append(h,make('p','Há um combate que pode ser retomado.'),actions);document.body.append(d);
   d.addEventListener('close',()=>{const choice=d.returnValue||'resume';d.remove();resolve(choice);},{once:true});
   d.showModal();
 });
}
async function loadScene(nextId,nextMode,{fromPicker=false,choose=false}={}){
 if(busy)return;
 if(fromPicker&&!await leaveCurrent())return;
 if(busy)return;
 const wasReady=ready,previousMode=mode;
 busy=true;ready=false;lockPhaseTools();stopTimer();
 try{
   if(writing)await writing;
   const template=nextId?await read(templateKey(nextId)):null;
   const recovery=nextMode==='run'?await read(runKey(nextId)):null;
   const restart=choose&&nextId&&template&&resumable(recovery)&&(await chooseRecovery())==='saved';
   const recovered=nextMode==='run'&&!restart&&(nextId?resumable(recovery)||!template&&!!recovery:!!recovery);
   const state=recovered?recovery:template;
   if(nextId&&nextMode==='run'&&!state)throw Error('Este cenário ainda não foi salvo na preparação.');
   const previous=await map.snapshot();
   try{
     if(state||fromPicker)mapState(state,nextMode,!recovered);
     else if(nextMode==='prepare')mapState(null,nextMode,true);
     const current=await map.snapshot();
     let token=recovery?.runToken??null;
     if(restart){
       const checkpoint=freshRun(current);
       await write([[runKey(nextId),checkpoint]]);
       token=checkpoint.runToken;
     }
     id=nextId;mode=nextMode;runToken=token;ready=true;
     baseline(current,recovered&&resumable(recovery)?'✓ Combate retomado':template?'Cenário salvo carregado':nextMode==='prepare'?'Salve para registrar o cenário. O combate começa na fase 1.':'Retomada automática ativa');
     if(fromPicker||choose)setUrl();
     if(fromPicker)picker.close();
   }catch(error){
     mapState(previous,previousMode,false);
     throw error;
   }
 }catch(error){
   ready=wasReady;alert('Falha ao carregar cenário. '+error.message);
 }finally{
   observer.takeRecords();
   busy=false;updateBar();
 }
}
async function restoreSaved(){
 if(busy||!ready)return;
 busy=true;lockPhaseTools();stopTimer();
 try{
   if(writing)await writing;
   const saved=id?await read(templateKey(id)):null;
   if(id&&!saved)throw Error('Salve o cenário antes de usar o reset do cenário.');
   const previous=await map.snapshot();
   try{
     mapState(saved,mode,true);
     const state=await map.snapshot();
     if(mode==='run'){
       const checkpoint=freshRun(state);
       await write([[runKey(id),checkpoint]]);
       runToken=checkpoint.runToken;
     }
     baseline(state,id?'✓ Cenário restaurado ao último salvamento':'✓ Combate reiniciado');
   }catch(error){
     mapState(previous,mode,false);
     throw error;
   }
 }catch(error){
   alert('Não foi possível resetar. '+error.message);
 }finally{
   observer.takeRecords();
   closeModal('resetModal');busy=false;updateBar();
 }
}
function schedule(){
 if(!ready||busy||stale)return;
 dirty=true;revision++;
 if(mode==='prepare'){
   save.textContent='Salvar cenário';
   status.textContent=map.phaseNames.length>1?'Alterações pendentes · O combate começa na fase 1':'Alterações aguardando salvamento';
   return;
 }
 if(timer===null&&!writing)timer=setTimeout(()=>{timer=null;void flushAutosave();},1500);
}
async function flushAutosave(){
 stopTimer();
 if(writing){await writing;if(dirty&&ready&&!busy&&!stale&&mode==='run')return flushAutosave();return;}
 if(mode!=='run'||!ready||busy||!dirty||stale)return;
 const version=revision,key=runKey(id),token=runToken;
 status.textContent='Salvando retomada do combate…';
 writing=(async()=>{
   try{
     const state=await map.snapshot(),sig=signature(state),files=images(state);
     if(sig!==lastSignature||!sameImages(files,lastImages)){
       const committed=await write([[key,{...state,runToken:token,resumeAvailable:true}]],{key,token});
       if(!committed){
         stale=true;status.textContent='Este combate foi reiniciado em outra aba.';
         return;
       }
       lastSignature=sig;lastImages=files;
     }
     if(version===revision)dirty=false;
     status.textContent='✓ Retomada do combate salva';
   }catch(error){status.textContent='Falha ao salvar a retomada.';console.warn(error);}
   finally{
     writing=null;
     if(version!==revision&&dirty&&!stale&&!busy&&timer===null)timer=setTimeout(()=>{timer=null;void flushAutosave();},1500);
   }
 })();
 await writing;
}
function campaigns(){try{const data=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')||'[]');return Array.isArray(data)?data:[];}catch(_){return [];}}
function addFolder(parent,label){
 const folder=make('details'),summary=make('summary',label),children=make('div');
 summary.style.cssText='cursor:pointer;padding:8px;font-weight:600';
 children.style.cssText='padding-left:16px;display:grid;gap:6px';
 folder.append(summary,children);parent.append(folder);return children;
}
function openPicker(){
 if(busy)return;
 list.replaceChildren();let count=0;
 for(const campaign of campaigns()){
   const sessions=(campaign.sessoes||[]).filter(s=>s.cenarios?.length);
   if(!sessions.length)continue;
   const group=addFolder(list,campaign.nome||'Campanha');
   for(const session of sessions){
     const rows=addFolder(group,session.titulo||'Sessão');
     for(const scene of session.cenarios){
       if(!scene?.id)continue;
       count++;
       const b=button(scene.nome||'Cenário',()=>loadScene(scene.id,'run',{fromPicker:true,choose:true}));
       b.style.textAlign='left';rows.append(b);
     }
   }
 }
 if(!count)list.append(make('p','Nenhum cenário cadastrado. Crie um no Gestor de Campanhas.'));
 picker.showModal();
}

const observer=new MutationObserver(schedule);
observer.observe(map.svg,{subtree:true,childList:true,attributes:true,attributeFilter:['d','transform','href','fill','opacity','display','points','width','height']});
const baseFile=el('baseMapFile');
if(baseFile)baseFile.onchange=async()=>{
 const file=baseFile.files[0];baseFile.value='';
 if(!file||busy||baseFile.disabled)return;
 baseFile.disabled=true;
 try{
   RPGSecurity.file(file);
   const layout=await RPGBaseMap.read(RPGSecurity.parse(await file.text()),RPGSecurity);
   if(!await RPGDialog.confirm('Substituir o mapa atual pelo mapa da base? Os combatentes serão mantidos e reposicionados.'))return;
   if(busy)return;
   const previous=await map.snapshot();
   try{map.restore(RPGBaseMap.trackerState(layout,previous));}
   catch(error){map.restore(previous);throw error;}
   renderPhases();schedule();await flushAutosave();
   if(mode==='run'&&!dirty)status.textContent='Mapa importado. Retomada do combate salva.';
 }catch(error){alert('Não foi possível importar o mapa da base. '+error.message);}
 finally{baseFile.disabled=false;}
};
for(const event of ['rpg-combat-state-change','advanced-map-tokens','advanced-movement-change'])window.addEventListener(event,schedule);
document.addEventListener('change',e=>{if(e.target.closest('#mapViewport')||e.target.id==='freePlacement')schedule();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)void flushAutosave();});
window.addEventListener('pagehide',()=>{void flushAutosave();});
window.addEventListener('beforeunload',e=>{if(dirty||writing){void flushAutosave();e.preventDefault();e.returnValue='';}});
window.RPGSceneAutosave={flush:flushAutosave,get ready(){return ready;},get dirty(){return dirty;},key:autosaveKey};
header?.addEventListener('click',openPicker);el('scenePickerClose')?.addEventListener('click',()=>picker.close());
el('advancedResetConfirm')?.addEventListener('click',restoreSaved);
map.svg.addEventListener('pointerup',schedule);
updateBar();void loadScene(id,mode,{choose:query.get('start')==='choose'});
})();
