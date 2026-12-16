/* Wait for the migration before evaluating classic application scripts. */
(async function(){
 const tags=[...document.querySelectorAll('script[data-rpg-src]')];
 const status=document.createElement('div');status.setAttribute('role','status');status.style.cssText='position:fixed;inset:0;z-index:2147483646;background:#161616;color:white;display:grid;place-content:center;font:16px sans-serif;text-align:center;padding:24px';status.textContent='Carregando dados do RPG-Systema…';document.body.append(status);
 try{
  await window.RPGStorage.init();
  for(const tag of tags){await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=tag.dataset.rpgSrc;s.async=false;s.onload=resolve;s.onerror=()=>reject(Error('Não foi possível carregar '+s.src));tag.replaceWith(s);});}
  window.dispatchEvent(new Event("rpg-storage-loaded"));status.remove();
 }catch(e){console.error(e);status.textContent='Não foi possível abrir o armazenamento. Seus dados antigos não foram apagados antes da confirmação da migração. '+e.message;const b=document.createElement('button');b.textContent='Tentar novamente';b.onclick=()=>location.reload();status.append(b);}
})();
