/* Espelha apenas a árvore SVG do mapa em uma janela local, sem capturar a tela do mestre. */
(function(root){
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const tags=new Set('defs clipPath pattern g rect image path circle ellipse text polygon polyline line'.split(' '));
  const attrs=new Set('id class x y x1 x2 y1 y2 cx cy r rx ry width height d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity transform clip-path clip-rule patternUnits patternContentUnits patternTransform preserveAspectRatio font-size font-weight text-anchor dominant-baseline paint-order pointer-events visibility display href vector-effect'.split(' '));
  const safeImage=v=>/^blob:/.test(v)||/^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif|svg\+xml)(?:;[^,]*)?,/i.test(v);
  function copyAttrs(from,to){
    const wanted=new Map();
    for(const a of from.attributes){
      if(!attrs.has(a.name))continue;
      if(a.name==='href'&&(from.localName!=='image'||!safeImage(a.value)))continue;
      wanted.set(a.name,a.value);
    }
    // At overview zoom, the original hides the grid through an inline display rule.
    if(from.style?.display==='none')wanted.set('display','none');
    for(const a of Array.from(to.attributes))if(!wanted.has(a.name))to.removeAttribute(a.name);
    for(const [k,v] of wanted)if(to.getAttribute(k)!==v)to.setAttribute(k,v);
  }
  function copyChildren(from,to){
    // No tooltips or accessibility labels from tokens: those contain private HP.
    const children=Array.from(from.children).filter(n=>n.namespaceURI===NS&&tags.has(n.localName));
    for(let i=0;i<children.length;i++){
      const src=children[i];let dst=to.children[i];
      if(!dst||dst.localName!==src.localName||dst.namespaceURI!==NS){
        const node=to.ownerDocument.createElementNS(NS,src.localName);
        if(dst)to.replaceChild(node,dst);else to.appendChild(node);
        dst=node;
      }
      copyAttrs(src,dst);
      if(src.localName==='text'){
        if(dst.textContent!==src.textContent)dst.textContent=src.textContent;
      }else copyChildren(src,dst);
    }
    while(to.children.length>children.length)to.lastElementChild.remove();
  }
  function syncMap(source,target){
    const paper=source.querySelector('#mapPaper');
    const width=Number(paper?.getAttribute('width')),height=Number(paper?.getAttribute('height'));
    const full=source.id==='battleMap'&&Number.isFinite(width)&&Number.isFinite(height)&&width>0&&height>0;
    const view=full?'0 0 '+width+' '+height:source.getAttribute('viewBox');
    const ownCamera=target.hasAttribute('data-view-camera');
    if(!ownCamera&&view&&target.getAttribute('viewBox')!==view)target.setAttribute('viewBox',view);
    copyChildren(source,target);
    if(full)root.AdvancedViewerLayers?.(target);
    if(ownCamera)target.dispatchEvent(new target.ownerDocument.defaultView.Event('rpg-map-frame'));
  }
  // Pure DOM projection is separately testable without opening windows.
  if(typeof module!=='undefined'&&module.exports){module.exports={syncMap,copyChildren,safeImage};return;}
  root.RPGMapProjection={syncMap,copyChildren,safeImage};
  const source=document.getElementById('battleMap'),button=document.getElementById('mapTv');
  if(!source||!button)return;
  const url=new URL('tracker-map-display.html',location.href);
  let popup=null,observer=null,monitor=null,scheduled=null,target=null,dirty=false;
  function label(active){
    button.setAttribute('aria-pressed',String(active));
    button.classList.toggle('tool-active',active);
    button.title=active?'Encerrar transmissão para a TV':'Abrir mapa em uma segunda janela para a TV';
    button.setAttribute('aria-label',button.title);
    button.querySelector('span').textContent=active?'Encerrar local':'Local';
  }
  function stop(close=true){
    if(observer){observer.disconnect();observer=null;}
    clearInterval(monitor);monitor=null;clearTimeout(scheduled);scheduled=null;
    const previous=popup;popup=null;target=null;dirty=false;
    label(false);
    if(previous&&close){try{if(!previous.closed){previous.postMessage({type:'rpg-map-tv-stop'},location.origin);previous.close();}}catch(e){}}
  }
  function screen(){
    if(!popup||popup.closed){stop(false);return null;}
    // Never write into a popup that was navigated away from the designated viewer.
    try{
      if(popup.location.href==='about:blank')return null;
      if(popup.location.origin!==url.origin||popup.location.pathname!==url.pathname){stop(false);return null;}
      return popup.document.getElementById('tvMap');
    }catch(e){stop(false);return null;}
  }
  function flush(){
    clearTimeout(scheduled);scheduled=null;
    if(!popup)return;
    const next=screen();if(!next)return;
    if(next!==target){target=next;dirty=true;}
    if(!dirty)return;
    try{
      syncMap(source,target);
      const status=target.ownerDocument.getElementById('tvStatus');if(status)status.hidden=true;
      dirty=false;
    }catch(e){console.warn('Falha ao atualizar mapa da TV:',e);stop();}
  }
  function schedule(){
    dirty=true;
    if(scheduled===null)scheduled=setTimeout(flush,33);
  }
  function open(){
    if(popup){stop();return;}
    const next=root.open(url.href,'_blank','popup,width=1100,height=740,resizable=yes,scrollbars=no');
    if(!next){alert('O navegador bloqueou a janela. Permita pop-ups deste site e tente novamente.');return;}
    popup=next;label(true);dirty=true;
    observer=new MutationObserver(schedule);
    observer.observe(source,{attributes:true,childList:true,characterData:true,subtree:true});
    // Also handles first load, manual close, reload and changes while the master is unfocused.
    monitor=setInterval(flush,300);
    schedule();
  }
  button.addEventListener('click',open);
  root.addEventListener('pagehide',()=>stop());
  label(false);
})(typeof window==='undefined'?globalThis:window);
