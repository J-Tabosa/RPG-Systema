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
    if(from.id==='fogLayer'){wanted.set('opacity','1');wanted.set('fill','#090a0c');}
    if(from.style?.display==='none')wanted.set('display','none');
    for(const a of Array.from(to.attributes))if(!wanted.has(a.name))to.removeAttribute(a.name);
    for(const [k,v] of wanted)if(to.getAttribute(k)!==v)to.setAttribute(k,v);
  }
  function copyChildren(from,to){
    // No tooltips or accessibility labels from tokens: those contain private HP.
    const children=Array.from(from.children).filter(n=>n.namespaceURI===NS&&tags.has(n.localName)&&n.getAttribute('data-fog-hidden')!=='true'&&!n.id.startsWith('rpgFog'));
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
    const view=source.getAttribute('viewBox');
    if(view&&target.getAttribute('viewBox')!==view)target.setAttribute('viewBox',view);
    const savedDefs=Array.from(target.querySelectorAll('defs > [id^="rpgFog"]'));
    const savedDecor=target.querySelector('#rpgFogDecor');
    for(const n of savedDefs)n.remove();if(savedDecor)savedDecor.remove();
    copyChildren(source,target);
    if(!target.querySelector('#fogLayer'))return;
    // Keep a solid mask; animate only decorative clouds above it.
    const fog=target.querySelector('#fogLayer'),d=fog.getAttribute('d')||'';
    if(!d||!target.isConnected)return;
    let defs=target.querySelector('defs');
    if(!defs){defs=target.ownerDocument.createElementNS(NS,'defs');target.prepend(defs);}
    if(savedDefs.length&&savedDecor){defs.append(...savedDefs);for(const p of savedDecor.children)p.setAttribute('d',d);fog.after(savedDecor);return;}
    const make=(tag,attrs)=>{const n=target.ownerDocument.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
    // Fractal smoke, no tiled circles or visible cell outlines.
    const filter=make('filter',{id:'rpgFogSmoke',x:'-35%',y:'-35%',width:'170%',height:'170%','color-interpolation-filters':'sRGB'});
    const noise=make('feTurbulence',{type:'fractalNoise',baseFrequency:'.012 .018',numOctaves:'4',seed:'19',result:'noise'});
    noise.append(make('animate',{attributeName:'baseFrequency',values:'.012 .018;.017 .012;.012 .018',dur:'19s',repeatCount:'indefinite'}));
    filter.append(noise,make('feColorMatrix',{in:'noise',type:'matrix',values:'0 0 0 0 .19  0 0 0 0 .20  0 0 0 0 .22  2.3 0 0 0 -0.95',result:'smoke'}),make('feGaussianBlur',{in:'SourceAlpha',stdDeviation:'18',result:'soft'}),make('feComposite',{in:'smoke',in2:'soft',operator:'in'}));
    defs.append(filter);
    const edge=make('filter',{id:'rpgFogEdgeFilter',x:'-40%',y:'-40%',width:'180%',height:'180%','color-interpolation-filters':'sRGB'});
    const turbulence=make('feTurbulence',{type:'fractalNoise',baseFrequency:'.018 .024',numOctaves:'3',seed:'8',result:'noise'});
    turbulence.append(make('animate',{attributeName:'baseFrequency',values:'.018 .024;.025 .016;.018 .024',dur:'14s',repeatCount:'indefinite'}));
    edge.append(turbulence,make('feDisplacementMap',{in:'SourceGraphic',in2:'noise',scale:'36',xChannelSelector:'R',yChannelSelector:'G'}),make('feGaussianBlur',{stdDeviation:'11'}));
    defs.append(edge);
    const decor=make('g',{id:'rpgFogDecor','pointer-events':'none'});
    // The opaque interior is retained; only the outward fringe is feathered.
    decor.append(make('path',{id:'rpgFogEdge',d,fill:'#070809','fill-rule':'evenodd',stroke:'#08090a','stroke-width':'44',filter:'url(#rpgFogEdgeFilter)',opacity:'.94'}),make('path',{id:'rpgFogDriftA',d,fill:'#000','fill-rule':'evenodd',stroke:'#000','stroke-width':'34',filter:'url(#rpgFogSmoke)'}));
    fog.after(decor);
    const doc=target.ownerDocument;
    if(doc.head&&!doc.getElementById('rpgFogAnimationCSS')){
      const style=doc.createElement('style');style.id='rpgFogAnimationCSS';
      style.textContent=`
        #rpgFogEdge{animation:rpgFogBreathe 9s ease-in-out infinite alternate}
        #rpgFogDriftA{animation:rpgFogSmokePulse 13s ease-in-out infinite alternate}
        @keyframes rpgFogBreathe{from{stroke-width:32;opacity:.85}to{stroke-width:58;opacity:1}}
        @keyframes rpgFogSmokePulse{from{opacity:.65}to{opacity:1}}
        @media(prefers-reduced-motion:reduce){#rpgFogEdge,#rpgFogDriftA{animation:none}}
      `;doc.head.append(style);
    }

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
