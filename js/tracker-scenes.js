/* Cenários locais, separados do estado das fichas. */
(function(){
 const map=window.AdvancedMap;if(!map)return;
 const el=id=>document.getElementById(id), q=new URLSearchParams(location.search), id=q.get('scene'), mode=q.get('mode')||'prepare';
 const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('rpg_scenarios',1);r.onupgradeneeded=()=>r.result.createObjectStore('scenes');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
 async function store(key,value){const d=await db();try{return await new Promise((resolve,reject)=>{const t=d.transaction('scenes',value===undefined?'readonly':'readwrite'),s=t.objectStore('scenes'),r=value===undefined?s.get(key):s.put(value,key);t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}finally{d.close();}}
 const bar=document.createElement('div');bar.className='modal-actions';bar.style.cssText='display:flex;flex-wrap:wrap;gap:6px;padding:6px';
 el('mapViewport').before(bar);
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='btn sm';b.textContent=label;b.onclick=fn;bar.append(b);return b;}
 let tool=null,drag=null;
 const hide=button('Ocultar FOG',()=>select(true)), reveal=button('Revelar FOG',()=>select(false));
 function select(v){tool=tool===v?null:v;hide.setAttribute('aria-pressed',String(tool===true));reveal.setAttribute('aria-pressed',String(tool===false));}
 button('Ocultar tudo',()=>map.setFogAll(true));button('Revelar tudo',()=>map.setFogAll(false));button('Sair da FOG',()=>{tool=null;hide.setAttribute('aria-pressed','false');reveal.setAttribute('aria-pressed','false');});
 function paint(e){const p=map.point(e);return p&&map.cellAt(p.x,p.y);}
 map.svg.addEventListener('pointerdown',e=>{if(tool===null||e.button!==0)return;e.stopImmediatePropagation();e.preventDefault();const p=paint(e);if(p){drag={id:e.pointerId,p};map.setFogCell(p,tool);map.svg.setPointerCapture(e.pointerId);}},true);
 map.svg.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;e.stopImmediatePropagation();const p=paint(e);if(p){map.routeCells(drag.p,p,c=>map.setFogCell(c,tool));drag.p=p;}},true);
 for(const name of ['pointerup','pointercancel','lostpointercapture'])map.svg.addEventListener(name,e=>{if(drag?.id===e.pointerId){drag=null;e.stopImmediatePropagation();}},true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){tool=null;hide.setAttribute('aria-pressed','false');reveal.setAttribute('aria-pressed','false');}});
 if(!id)return;
 const title=document.createElement('strong');title.textContent=mode==='prepare'?'Preparação de cenário':'Execução de cenário';bar.prepend(title);
 const key=id+(mode==='prepare'?':template':':run');
 const save=button('Salvar cenário',async()=>{save.disabled=true;try{await store(key,await map.snapshot());alert('Cenário salvo neste navegador.');}catch(e){alert('Não foi possível salvar: '+e.message);}finally{save.disabled=false;}});
 button('Voltar à campanha',()=>{if(confirm('Voltar à campanha? Salve antes de sair.'))location.href='campanha.html';});
 async function load(){try{const state=await store(key)||(mode==='prepare'?null:await store(id+':template'));if(state)map.restore(state);if(mode==='prepare'){const f=el('freePlacement');f.checked=true;f.dispatchEvent(new Event('change'));}}catch(e){alert('Falha ao carregar cenário: '+e.message);}}
 load();
})();
