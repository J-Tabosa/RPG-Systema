/* Segunda tela: não carrega fichas, armazenamento ou motor de combate. */
(function(){
  'use strict';
  const button=document.getElementById('tvFullscreen'),status=document.getElementById('tvStatus');
  const svg=document.getElementById('tvMap'),controls=document.getElementById('tvControls');
  const supported=typeof document.documentElement.requestFullscreen==='function';
  button.hidden=!supported;
  new MutationObserver(()=>{controls.hidden=!status.hidden;}).observe(status,{attributes:true,attributeFilter:['hidden']});
  async function fullscreen(){
    if(!supported)return;
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch(e){button.title='Tela cheia bloqueada pelo navegador. Use F11.';}
  }
  button.addEventListener('click',fullscreen);
  document.addEventListener('keydown',e=>{if(e.key.toLowerCase()==='f'&&!e.ctrlKey&&!e.metaKey&&!e.altKey){e.preventDefault();fullscreen();}});
  function disconnected(){
    svg.replaceChildren();controls.hidden=true;status.hidden=false;status.textContent='Transmissão encerrada.\nAbra novamente pelo Combat Tracker Avançado.';
  }
  // The master writes only the sanitized SVG into this same-origin document.
  window.addEventListener('message',e=>{
    if(e.origin!==location.origin||e.source!==window.opener)return;
    if(e.data?.type==='rpg-map-tv-stop')disconnected();
  });
  const timer=setInterval(()=>{
    if(!window.opener||window.opener.closed){disconnected();clearInterval(timer);}
  },1000);
  if(!window.opener){disconnected();clearInterval(timer);}
})();
