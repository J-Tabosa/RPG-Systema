/* Cenários locais. Mantém o banco, chaves e formatos existentes. */
(function(){
 const map=window.AdvancedMap;if(!map)return;
 const el=id=>document.getElementById(id),q=new URLSearchParams(location.search);
 if(typeof map.snapshot!=='function'||typeof map.setFogCell!=='function'){alert('Arquivos do mapa desatualizados. Atualize a página.');return;}
 const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('rpg_scenarios',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('scenes'))r.result.createObjectStore('scenes');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 async function store(key,value){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('scenes',value===undefined?'readonly':'readwrite'),s=t.objectStore('scenes'),r=value===undefined?s.get(key):s.put(value,key);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}finally{d.close();}}
 const clear=el('fogClear');if(clear)clear.onclick=()=>{if(confirm('Limpar toda a FOG?'))map.setFogAll(false);};
 let id=q.get('scene'),mode=q.get('mode')==='prepare'?'prepare':'run',busy=false,changed=false,ready=false,dirty=false,timer=null,writing=null,lastSignature=null,lastBlob=null,revision=0;
 const freeKey='tracker-autosave:run';
 const autosaveKey=()=>id?id+(mode==='prepare'?':prepare-auto':':run'):freeKey;
 const signature=state=>JSON.stringify({...state,image:state.image?{...state.image,blob:undefined}:null});
 const picker=el('scenePicker'),list=el('scenePickerList'),header=el('sceneFolder');
 function make(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
 function button(label,fn,cls='btn sm'){const b=make('button',label,cls);b.type='button';b.onclick=fn;return b;}
 const bar=make('div','','modal-actions');bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;padding:6px';
 el('mapViewport').before(bar);
 const status=make('span','Autosave: preparando…','worldbook-muted');status.setAttribute('role','status');status.style.cssText='font-size:11px;align-self:center;color:var(--muted)';
 const save=button('Salvar cenário',async()=>{
   if(busy||!id)return;await flushAutosave();if(busy)return;busy=true;save.disabled=true;save.textContent='Salvando…';
   try{const state=await map.snapshot();await store(id+':template',state);await store(id+':prepare-auto',state);changed=false;dirty=false;save.textContent='Cenário salvo ✓';lastSignature=signature(state);lastBlob=state.image?.blob||null;}
   catch(e){save.textContent='Salvar cenário';alert('Não foi possível salvar: '+(e?.name==='QuotaExceededError'?'Espaço insuficiente no navegador.':e.message));}
   finally{busy=false;save.disabled=false;}
 });
 function updateBar(){
   bar.replaceChildren();bar.hidden=false;bar.style.display='flex';
   if(id&&mode==='prepare')bar.append(make('strong','Preparação de cenário'),save,button('Voltar à campanha',async()=>{await flushAutosave();if(dirty&&!confirm('Não foi possível salvar as alterações. Sair mesmo assim?'))return;location.href='campanha.html';}));
   bar.append(status);
 }
 function campaigns(){try{const data=JSON.parse(RPGStorage.getItem('rpg_campanhas_v1')||'[]');return Array.isArray(data)?data:[];}catch(_){return [];}}
 function addFolder(parent,label){const folder=make('details');const summary=make('summary',label);summary.style.cssText='cursor:pointer;padding:8px;font-weight:600';folder.append(summary);const children=make('div');children.style.cssText='padding-left:16px;display:grid;gap:6px';folder.append(children);parent.append(folder);return children;}
 function openPicker(){
   if(busy)return;list.replaceChildren();const all=campaigns();let count=0;
   for(const campaign of all){const sessions=Array.isArray(campaign.sessoes)?campaign.sessoes:[];if(!sessions.some(s=>Array.isArray(s.cenarios)&&s.cenarios.length))continue;
     const group=addFolder(list,campaign.nome||'Campanha');
     for(const session of sessions){if(!Array.isArray(session.cenarios)||!session.cenarios.length)continue;
       const rows=addFolder(group,session.titulo||'Sessão');
       for(const scene of session.cenarios){if(!scene?.id)continue;count++;const b=button('📄 '+(scene.nome||'Cenário'),async()=>{if(!confirm('Carregar este cenário no tracker? O combate atual será substituído.'))return;await loadScene(scene.id,'run',true);});b.style.textAlign='left';rows.append(b);}
     }
   }
   if(!count)list.append(make('p','Nenhum cenário encontrado. Crie um cenário no Gestor de Campanhas.'));
   if(mode==='run')list.prepend(button('Salvar progresso da partida atual',async()=>{if(busy)return;schedule();await flushAutosave();alert(dirty?'Falha ao salvar. O estado atual foi mantido.':'Progresso salvo. O cenário original não foi alterado.');}));
   picker.showModal();
 }
 async function loadScene(nextId,nextMode,fromPicker=false){
   if(busy)return;
   if(fromPicker){await flushAutosave();if(dirty){alert('Não foi possível salvar o combate atual. Tente novamente antes de trocar de cenário.');return;}}
   busy=true;ready=false;save.disabled=true;
   try{
     const state=nextId?(nextMode==='prepare'?await store(nextId+':prepare-auto')||await store(nextId+':template'):await store(nextId+':run')||await store(nextId+':template')):await store(freeKey);
     if(!state&&nextId&&nextMode==='run'){alert('Este cenário ainda não foi salvo no Gestor de Campanhas.');return;}
     if(fromPicker&&state){
       const previous=await map.snapshot();
       try{resetCombat();map.setPreparation?.(nextMode==='prepare');map.restore(state);}
       catch(error){map.setPreparation?.(mode==='prepare');map.restore(previous);throw error;}
     }else if(state)map.restore(state);
     id=nextId;mode=nextMode;map.setPreparation?.(mode==='prepare');
     const f=el('freePlacement');if(mode==='prepare'&&f){f.checked=true;f.dispatchEvent(new Event('change'));}
     if(fromPicker){const url=new URL(location.href);url.searchParams.set('scene',id);url.searchParams.set('mode',mode);history.replaceState(null,'',url);picker.close();}
     changed=false;dirty=false;const baseline=await map.snapshot();lastSignature=signature(baseline);lastBlob=baseline.image?.blob||null;status.textContent=state?'✓ Último estado recuperado':'Autosave ativo';save.textContent='Salvar cenário';updateBar();
   }catch(e){alert('Falha ao carregar cenário: '+e.message);}
   finally{busy=false;save.disabled=false;ready=true;}
 }
 function schedule(){if(!ready)return;dirty=true;revision++;if(!timer&&!writing)timer=setTimeout(()=>{timer=null;void flushAutosave();},1500);}
 async function flushAutosave(){
   if(timer){clearTimeout(timer);timer=null;}if(writing){await writing;if(dirty&&ready&&!busy)return flushAutosave();return;}
   if(!ready||busy||!dirty)return;
   const version=revision,key=autosaveKey();status.textContent='Salvando progresso…';
   writing=(async()=>{try{const state=await map.snapshot(),sig=signature(state),blob=state.image?.blob||null;
     if(sig!==lastSignature||blob!==lastBlob){await store(key,state);lastSignature=sig;lastBlob=blob;}
     if(version===revision)dirty=false;status.textContent='✓ Autosave '+new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',second:'2-digit'});
   }catch(e){status.textContent='Falha no autosave — estado mantido nesta aba';console.warn(e);}
   finally{writing=null;if(version!==revision&&dirty&&!timer)timer=setTimeout(()=>{timer=null;void flushAutosave();},1500);}})();await writing;
 }
 const observer=new MutationObserver(schedule);observer.observe(map.svg,{subtree:true,childList:true,attributes:true,attributeFilter:['d','transform','href','fill','opacity','display','points','width','height']});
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
     await flushAutosave();
     if(dirty)throw Error('O mapa atual ainda não foi salvo.');
     const previous=await map.snapshot();
     try{map.restore(RPGBaseMap.trackerState(layout,previous));}
     catch(error){map.restore(previous);throw error;}
     schedule();await flushAutosave();
     if(!dirty)status.textContent='Mapa da base importado e salvo';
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
 map.svg.addEventListener('pointerup',()=>{schedule();if(mode==='prepare'){changed=true;save.textContent='Salvar cenário';}});
 updateBar();void loadScene(id,mode);
})();
