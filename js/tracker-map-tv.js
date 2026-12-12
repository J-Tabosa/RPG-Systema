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
    if(from.id==='fogLayer'){wanted.set('opacity','1');wanted.set('fill','#101217');}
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
    if(!d)return;
    let defs=target.querySelector('defs');
    if(!defs){defs=target.ownerDocument.createElementNS(NS,'defs');target.prepend(defs);}
    if(savedDefs.length&&savedDecor){defs.append(...savedDefs);for(const p of savedDecor.children)p.setAttribute('d',d);fog.after(savedDecor);return;}
    const make=(tag,attrs)=>{const n=target.ownerDocument.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
    // Local rendering only; these generated nodes are stripped and rebuilt by the receiver.
    const pattern=make('pattern',{id:'rpgFogTexture',patternUnits:'userSpaceOnUse',width:256,height:256});
    let seed=721;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    for(let i=0;i<18;i++){
      const x=random()*256,y=random()*256,r=32+random()*75,id='rpgFogCloud'+i;
      const gradient=make('radialGradient',{id});
      gradient.append(make('stop',{offset:'0%','stop-color':i%3===0?'#a0a9b5':'#697583','stop-opacity':'.32'}),make('stop',{offset:'100%','stop-color':'#697583','stop-opacity':'0'}));
      defs.append(gradient);
      for(const dx of [-256,0,256])for(const dy of [-256,0,256])pattern.append(make('circle',{cx:x+dx,cy:y+dy,r,fill:'url(#'+id+')'}));
    }
    defs.append(pattern);
    const second=make('pattern',{id:'rpgFogTexture2',patternUnits:'userSpaceOnUse',width:256,height:256});
    for(const c of pattern.children)second.append(c.cloneNode(true));
    defs.append(second);
    pattern.append(make('animateTransform',{attributeName:'patternTransform',type:'translate',from:'0 0',to:'256 256',dur:'24s',repeatCount:'indefinite'}));
    second.append(make('animateTransform',{attributeName:'patternTransform',type:'translate',from:'0 0',to:'-256 256',dur:'37s',repeatCount:'indefinite'}));
    const filter=make('filter',{id:'rpgFogEdgeFilter',x:'-25%',y:'-25%',width:'150%',height:'150%'});
    filter.append(make('feTurbulence',{type:'fractalNoise',baseFrequency:'.035',numOctaves:'3',seed:'7',result:'noise'}),make('feDisplacementMap',{in:'SourceGraphic',in2:'noise',scale:'17',xChannelSelector:'R',yChannelSelector:'G'}),make('feGaussianBlur',{stdDeviation:'3'}));
    defs.append(filter);
    const decor=make('g',{id:'rpgFogDecor','pointer-events':'none'});
    decor.append(make('path',{id:'rpgFogEdge',d,fill:'none',stroke:'#65717d','stroke-width':'13','stroke-opacity':'.5',filter:'url(#rpgFogEdgeFilter)'}),make('path',{id:'rpgFogDriftA',d,fill:'url(#rpgFogTexture)','fill-rule':'evenodd'}),make('path',{id:'rpgFogDriftB',d,fill:'url(#rpgFogTexture2)','fill-rule':'evenodd',opacity:'.65'}));
    fog.after(decor);
    const doc=target.ownerDocument;
    if(doc.head&&!doc.getElementById('rpgFogAnimationCSS')){
      const style=doc.createElement('style');style.id='rpgFogAnimationCSS';
      style.textContent=`
        #rpgFogTexture{animation:rpgFogDriftA 24s linear infinite}
        #rpgFogTexture2{animation:rpgFogDriftB 37s linear infinite}
        #rpgFogEdge{animation:rpgFogBreathe 6s ease-in-out infinite alternate}
        @keyframes rpgFogDriftA{from{transform:translate(0,0)}to{transform:translate(256px,256px)}}
        @keyframes rpgFogDriftB{from{transform:translate(0,0)}to{transform:translate(-256px,256px)}}
        @keyframes rpgFogBreathe{from{stroke-width:8;stroke-opacity:.28}to{stroke-width:21;stroke-opacity:.62}}
        @media(prefers-reduced-motion:reduce){#rpgFogTexture,#rpgFogTexture2,#rpgFogEdge{animation:none}}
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
