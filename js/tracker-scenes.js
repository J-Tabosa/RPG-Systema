/* Cenários locais. Mantém o banco, chaves e formatos existentes. */
(function(){
 const map=window.AdvancedMap;if(!map)return;
 const el=id=>document.getElementById(id),q=new URLSearchParams(location.search);
 if(typeof map.snapshot!=='function'||typeof map.setFogCell!=='function'){alert('Arquivos do mapa desatualizados. Atualize a página.');return;}
 const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('rpg_scenarios',1);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('scenes'))r.result.createObjectStore('scenes');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 async function store(key,value){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('scenes',value===undefined?'readonly':'readwrite'),s=t.objectStore('scenes'),r=value===undefined?s.get(key):s.put(value,key);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}finally{d.close();}}
 const clear=el('fogClear');if(clear)clear.onclick=()=>{if(confirm('Limpar toda a FOG?'))map.setFogAll(false);};
 let id=q.get('scene'),mode=q.get('mode')==='prepare'?'prepare':'run',busy=false,changed=false;
 const picker=el('scenePicker'),list=el('scenePickerList'),header=el('sceneFolder');
 function make(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
 function button(label,fn,cls='btn sm'){const b=make('button',label,cls);b.type='button';b.onclick=fn;return b;}
 const bar=make('div','','modal-actions');bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;padding:6px';
 el('mapViewport').before(bar);
 const save=button('Salvar cenário',async()=>{
   if(busy||!id)return;busy=true;save.disabled=true;save.textContent='Salvando…';
   try{await store(id+':template',await map.snapshot());changed=false;save.textContent='Cenário salvo ✓';}
   catch(e){save.textContent='Salvar cenário';alert('Não foi possível salvar: '+(e?.name==='QuotaExceededError'?'Espaço insuficiente no navegador.':e.message));}
   finally{busy=false;save.disabled=false;}
 });
 function updateBar(){
   bar.replaceChildren();bar.hidden=!(id&&mode==='prepare');bar.style.display=bar.hidden?'none':'flex';
   if(!bar.hidden)bar.append(make('strong','Preparação de cenário'),save,button('Voltar à campanha',()=>{if(confirm('Voltar à campanha? Alterações não salvas serão perdidas.'))location.href='campanha.html';}));
 }
 function campaigns(){try{const data=JSON.parse(localStorage.getItem('rpg_campanhas_v1')||'[]');return Array.isArray(data)?data:[];}catch(_){return [];}}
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
   if(id&&mode==='run')list.prepend(button('Salvar progresso da partida atual',async()=>{if(busy)return;busy=true;try{await store(id+':run',await map.snapshot());alert('Progresso salvo. O cenário original não foi alterado.');}catch(e){alert('Falha ao salvar progresso: '+e.message);}finally{busy=false;}}));
   picker.showModal();
 }
 async function loadScene(nextId,nextMode,fromPicker=false){
   if(busy)return;busy=true;save.disabled=true;
   try{
     const state=await store(nextId+(nextMode==='prepare'?':template':':run'))||(nextMode==='run'?await store(nextId+':template'):null);
     if(!state&&nextMode==='run'){alert('Este cenário ainda não foi salvo no Gestor de Campanhas.');return;}
     if(fromPicker&&state){
       const previous=await map.snapshot();
       try{resetCombat();map.setPreparation?.(nextMode==='prepare');map.restore(state);}
       catch(error){map.setPreparation?.(mode==='prepare');map.restore(previous);throw error;}
     }else if(state)map.restore(state);
     id=nextId;mode=nextMode;map.setPreparation?.(mode==='prepare');
     const f=el('freePlacement');if(mode==='prepare'&&f){f.checked=true;f.dispatchEvent(new Event('change'));}
     if(fromPicker){const url=new URL(location.href);url.searchParams.set('scene',id);url.searchParams.set('mode',mode);history.replaceState(null,'',url);picker.close();}
     changed=false;save.textContent='Salvar cenário';updateBar();
   }catch(e){alert('Falha ao carregar cenário: '+e.message);}
   finally{busy=false;save.disabled=false;}
 }
 header?.addEventListener('click',openPicker);el('scenePickerClose')?.addEventListener('click',()=>picker.close());
 map.svg.addEventListener('pointerup',()=>{if(mode==='prepare'){changed=true;save.textContent='Salvar cenário';}});
 updateBar();if(id)void loadScene(id,mode);
})();