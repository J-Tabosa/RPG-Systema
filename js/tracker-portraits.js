/* Retratos do IndexedDB compartilhado pelas fichas e pelo bestiário. */
(function(){
  const cache=new Map(),pending=new Map();
  let database;
  const safe=value=>typeof value==='string'&&/^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif);base64,[a-z0-9+/=\s]+$/i.test(value)?value:null;
  function open(){
    if(!database)database=new Promise((resolve,reject)=>{
      if(!window.indexedDB){reject(Error('IndexedDB indisponível'));return;}
      const req=indexedDB.open('rpg_images_db',1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains('char_avatars'))req.result.createObjectStore('char_avatars',{keyPath:'id'});};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    }).catch(()=>null);
    return database;
  }
  function read(id){
    if(!id)return Promise.resolve(null);
    if(cache.has(id))return Promise.resolve(cache.get(id));
    if(pending.has(id))return pending.get(id);
    const task=open().then(db=>new Promise(resolve=>{
      if(!db){resolve(null);return;}
      try{const req=db.transaction('char_avatars','readonly').objectStore('char_avatars').get(id);
        req.onsuccess=()=>resolve(safe(req.result?.image));req.onerror=()=>resolve(null);
      }catch(e){resolve(null);}
    })).then(image=>{
      if(!image){const f=loadAllFichas().find(f=>f.id===id);image=safe(f?.characterImg);}
      cache.set(id,image);pending.delete(id);
      if(image)window.dispatchEvent(new Event('tracker-portraits-ready'));
      return image;
    });
    pending.set(id,task);return task;
  }
  function put(element,id){
    if(!id)return;
    read(id).then(src=>{
      if(!src||!element.isConnected||element.dataset.portrait!==id)return;
      if(element.querySelector('img'))return;
      const img=document.createElement('img');img.alt='';img.src=src;
      img.style.cssText='width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block;pointer-events:none';
      img.addEventListener('load',()=>{if(element.isConnected&&element.dataset.portrait===id){element.replaceChildren(img);element.style.overflow='hidden';}},{once:true});
    });
  }
  function refresh(){document.querySelectorAll('[data-portrait]').forEach(e=>put(e,e.dataset.portrait));}
  window.TrackerPortraits={get:id=>cache.get(id)||null,read,refresh};
  const root=document.getElementById('combatantList'),imports=document.getElementById('importModalContent');
  if(typeof MutationObserver!=='undefined'){
    const observer=new MutationObserver(refresh);for(const e of [root,imports])if(e)observer.observe(e,{childList:true,subtree:true});
    const track=document.getElementById('initiativeTrack');if(track)observer.observe(track,{childList:true,subtree:true});
  }
  refresh();
  window.addEventListener('focus',()=>{cache.clear();refresh();});
})();