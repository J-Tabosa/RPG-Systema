/* Cenários locais, separados do estado das fichas. */
(function(){
 const map=window.AdvancedMap;if(!map)return;
 if(typeof map.snapshot!=='function'||typeof map.setFogCell!=='function'){alert('Arquivos do mapa desatualizados. Atualize a página com Ctrl+F5.');return;}
 const el=id=>document.getElementById(id), q=new URLSearchParams(location.search), id=q.get('scene'), mode=q.get('mode')||'prepare';
 const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('rpg_scenarios',1);r.onupgradeneeded=()=>r.result.createObjectStore('scenes');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 async function store(key,value){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('scenes',value===undefined?'readonly':'readwrite'),s=t.objectStore('scenes'),r=value===undefined?s.get(key):s.put(value,key);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}finally{d.close();}}
 const bar=document.createElement('div');bar.className='modal-actions';bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;padding:6px';
 el('mapViewport').before(bar);
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='btn sm';b.textContent=label;b.onclick=fn;bar.append(b);return b;}
 const clear=el('fogClear');if(clear)clear.onclick=()=>{if(confirm('Limpar toda a FOG?'))map.setFogAll(false);};
 if(!id){bar.remove();return;}

 const title=document.createElement('strong');title.textContent=mode==='prepare'?'Preparação de cenário':'Execução de cenário';bar.prepend(title);
 const key=id+(mode==='prepare'?':template':':run');
 const save=button('Salvar cenário',async()=>{save.disabled=true;save.textContent='Salvando…';try{await store(key,await map.snapshot());save.textContent='Cenário salvo ✓';}catch(e){save.textContent='Salvar cenário';alert('Não foi possível salvar: '+(e?.name==='QuotaExceededError'?'Espaço de armazenamento insuficiente neste navegador.':e.message));}finally{save.disabled=false;}});
 button('Voltar à campanha',()=>{if(confirm('Voltar à campanha? Salve antes de sair.'))location.href='campanha.html';});
 async function load(){save.disabled=true;try{const state=await store(key)||(mode==='prepare'?null:await store(id+':template'));if(state)map.restore(state);if(mode==='prepare'){const f=el('freePlacement');f.checked=true;f.dispatchEvent(new Event('change'));}}catch(e){alert('Falha ao carregar cenário: '+e.message);}finally{save.disabled=false;}}
 load();
})();
