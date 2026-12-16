/* Espelha apenas a árvore SVG do mapa em uma janela local, sem capturar a tela do mestre. */
(function(root){
  'use strict';
  const NS='http://www.w3.org/2000/svg';
  const tags=new Set('defs clipPath mask pattern g rect image path circle ellipse text polygon polyline line'.split(' '));
  const attrs=new Set('id class x y x1 x2 y1 y2 cx cy r rx ry width height d points fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-dasharray stroke-linecap stroke-linejoin opacity transform clip-path clip-rule patternUnits patternContentUnits patternTransform preserveAspectRatio font-size font-weight text-anchor dominant-baseline paint-order pointer-events visibility display href vector-effect data-fog-tone data-fog-opacity data-fog-baked data-dungeon-active clipPathUnits mask maskUnits maskContentUnits'.split(' '));
  const safeImage=v=>/^blob:/.test(v)||/^data:image\/(?:png|jpeg|jpg|webp|gif|bmp|avif|svg\+xml)(?:;[^,]*)?,/i.test(v);
  function copyAttrs(from,to){
    const wanted=new Map();
    for(const a of from.attributes){
      if(!attrs.has(a.name))continue;
      if(a.name==='href'&&(from.localName!=='image'||!safeImage(a.value)))continue;
      wanted.set(a.name,a.name==='class'?a.value.split(/\s+/).filter(v=>v!=='group-selected').join(' '):a.value);
    }
    // At overview zoom, the original hides the grid through an inline display rule.
    if(from.id==='fogLayer'){const tone=Number(from.getAttribute('data-fog-tone')||0),opacity=Number(from.getAttribute('data-fog-opacity')??100);const shade=Math.round(Math.max(0,Math.min(100,tone))*2.55).toString(16).padStart(2,'0');wanted.set('opacity',from.getAttribute('data-fog-baked')==='true'&&opacity<100?'0':String(Math.max(0,Math.min(100,opacity))/100));wanted.set('fill','#'+shade.repeat(3));}
    if(from.style?.display==='none'&&from.id!=='gridLines')wanted.set('display','none');
    if(from.id==='gridLines')wanted.delete('display');
    for(const a of Array.from(to.attributes))if(!wanted.has(a.name))to.removeAttribute(a.name);
    for(const [k,v] of wanted)if(to.getAttribute(k)!==v)to.setAttribute(k,v);
  }
  const generated=n=>n.id?.startsWith('rpgFog');
  function copyChildren(from,to){
    // No tooltips or accessibility labels from tokens: those contain private HP.
    const children=Array.from(from.children).filter(n=>n.namespaceURI===NS&&tags.has(n.localName)&&(n.getAttribute('data-fog-hidden')!=='true'||n.id==='dungeonShade')&&!n.id.startsWith('rpgFog')&&n.id!=='groupMarquee');
    const existing=Array.from(to.children).filter(n=>!generated(n));
    for(let i=0;i<children.length;i++){
      const src=children[i];let dst=existing[i];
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
    for(let i=children.length;i<existing.length;i++)existing[i].remove();
  }
  const cameras=new WeakMap();
  function cameraWindow(base,zoom,fill,aspect){
    let w=base[2],h=base[3];if(fill&&aspect>0&&Number.isFinite(aspect)){if(w/h>aspect)w=h*aspect;else h=w/aspect;}
    return {w:w/zoom,h:h/zoom};
  }
  function setView(target,base,reset=false){
    const key=base.join(' ');let state=cameras.get(target);
    if(!state||state.key!==key||reset){state={key,base,zoom:1,fill:false,x:base[0]+base[2]/2,y:base[1]+base[3]/2};cameras.set(target,state);}
    const {w,h}=cameraWindow(base,state.zoom,state.fill,target.clientWidth/target.clientHeight);
    state.x=Math.max(base[0]+w/2,Math.min(base[0]+base[2]-w/2,state.x));
    state.y=Math.max(base[1]+h/2,Math.min(base[1]+base[3]-h/2,state.y));
    const view=[state.x-w/2,state.y-h/2,w,h].join(' ');
    if(target.getAttribute('viewBox')!==view)target.setAttribute('viewBox',view);
    return state;
  }
  function attachViewerCamera(target){
    if(target.dataset.viewerCamera)return;target.dataset.viewerCamera='true';target.style.pointerEvents='auto';target.style.touchAction='none';
    const controls=target.ownerDocument.createElement('div');controls.id='viewerCameraControls';controls.style.cssText='position:fixed;bottom:12px;right:12px;display:flex;gap:5px;z-index:2;opacity:.75';
    const update=(factor,reset=false)=>{const s=cameras.get(target);if(!s)return;if(!reset)s.zoom=Math.max(1,Math.min(8,s.zoom*factor));setView(target,s.base,reset);};
    const fill=()=>{const s=cameras.get(target);if(!s)return;s.fill=true;s.zoom=1;s.x=s.base[0]+s.base[2]/2;s.y=s.base[1]+s.base[3]/2;setView(target,s.base);};
    for(const [label,fn] of [['−',()=>update(1/1.25)],['Enquadrar',()=>update(1,true)],['Preencher',fill],['+',()=>update(1.25)]]){const b=target.ownerDocument.createElement('button');b.type='button';b.textContent=label;b.style.cssText='padding:8px;color:#eee;background:#171717dd;border:1px solid #777;border-radius:5px;cursor:pointer';b.onclick=fn;controls.append(b);}
    target.ownerDocument.body.append(controls);
    const RO=target.ownerDocument.defaultView?.ResizeObserver;if(RO)new RO(()=>{const s=cameras.get(target);if(s)setView(target,s.base);}).observe(target);
    target.addEventListener('wheel',e=>{e.preventDefault();update(Math.exp(-e.deltaY*.002));},{passive:false});
    const pointers=new Map();let previous=null;
    function measure(){const a=[...pointers.values()];return a.length===1?{x:a[0].x,y:a[0].y,d:0}:a.length>=2?{x:(a[0].x+a[1].x)/2,y:(a[0].y+a[1].y)/2,d:Math.hypot(a[0].x-a[1].x,a[0].y-a[1].y)}:null;}
    target.addEventListener('pointerdown',e=>{pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});target.setPointerCapture(e.pointerId);previous=measure();});
    target.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const next=measure(),s=cameras.get(target);if(s&&previous&&next){if(previous.d&&next.d)s.zoom=Math.max(1,Math.min(8,s.zoom*next.d/previous.d));const v=cameraWindow(s.base,s.zoom,s.fill,target.clientWidth/target.clientHeight),scale=Math.min(target.clientWidth/v.w,target.clientHeight/v.h);if(scale>0){s.x-=(next.x-previous.x)/scale;s.y-=(next.y-previous.y)/scale;}setView(target,s.base);}previous=next;});
    for(const name of ['pointerup','pointercancel','lostpointercapture'])target.addEventListener(name,e=>{pointers.delete(e.pointerId);previous=measure();});
  }
  // Mobile: bake two small cloud textures only when the fog mask changes.
  // The browser composites their opacity, instead of running fractal SVG filters each frame.
  function cloudNoise(x,y,seed){
    const hash=(a,b)=>{let n=Math.imul(a+seed,374761393)+Math.imul(b,668265263);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;};
    const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy,fx=u*u*(3-2*u),fy=v*v*(3-2*v);
    const a=hash(ix,iy)*(1-fx)+hash(ix+1,iy)*fx,b=hash(ix,iy+1)*(1-fx)+hash(ix+1,iy+1)*fx;return a*(1-fy)+b*fy;
  }
  function renderMobileFog(target,fog,d,tone,alpha,w,h,key){
    if(!(w>0&&h>0))return;
    const doc=target.ownerDocument,ratio=Math.min(1,640/Math.max(w,h));
    const canvas=doc.createElement('canvas');canvas.width=Math.max(1,Math.round(w*ratio));canvas.height=Math.max(1,Math.round(h*ratio));
    const ctx=canvas.getContext('2d',{willReadFrequently:true});if(!ctx)return;
    const sx=canvas.width/w,sy=canvas.height/h;
    ctx.setTransform(sx,0,0,sy,0,0);ctx.fillStyle='#fff';ctx.strokeStyle='#fff';ctx.lineWidth=44;
    ctx.filter='blur('+Math.max(2,11*ratio)+'px)';const path=new Path2D(d);ctx.fill(path,'evenodd');ctx.stroke(path);
    const mask=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    ctx.resetTransform();ctx.filter='none';
    const decor=doc.createElementNS(NS,'g');decor.id='rpgFogDecor';decor.setAttribute('data-cache',key);decor.setAttribute('pointer-events','none');decor.setAttribute('opacity',String(alpha));
    const pixels=ctx.createImageData(canvas.width,canvas.height);
    for(let phase=0;phase<2;phase++){
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
        const i=(y*canvas.width+x)*4;if(!mask[i+3]){pixels.data[i+3]=0;continue;}
        const nx=x/sx*.018+phase*.7,ny=y/sy*.018+phase*.45;
        const n=.65*cloudNoise(nx,ny,19)+.25*cloudNoise(nx*2,ny*2,23)+.1*cloudNoise(nx*4,ny*4,31);
        const shade=Math.max(0,Math.min(255,Math.round(tone*2.55+(n-.35)*60)));
        pixels.data[i]=shade;pixels.data[i+1]=shade;pixels.data[i+2]=shade;
        pixels.data[i+3]=Math.round(mask[i+3]*(.62+.38*n));
      }
      ctx.putImageData(pixels,0,0);
      const pic=doc.createElementNS(NS,'image');pic.id='rpgFogMobile'+phase;pic.setAttribute('href',canvas.toDataURL('image/png'));pic.setAttribute('width',w);pic.setAttribute('height',h);pic.setAttribute('preserveAspectRatio','none');decor.append(pic);
    }
    fog.after(decor);
    if(!doc.getElementById('rpgFogMobileCSS')){
      const style=doc.createElement('style');style.id='rpgFogMobileCSS';
      style.textContent='#rpgFogMobile1{animation:rpgFogMobileDrift 4s ease-in-out infinite alternate}@keyframes rpgFogMobileDrift{from{opacity:0}to{opacity:1}}@media(prefers-reduced-motion:reduce){#rpgFogMobile1{animation:none;opacity:.5}}';
      doc.head.append(style);
    }
  }
  // Keep the hidden pixels opaque. Feather the visible side and add a cloud
  // texture to the hidden side, so the outline no longer resembles a cutout.
  function dungeonFog(target,shade,sight,width,height){
    const doc=target.ownerDocument,defs=target.querySelector('defs'),old=target.querySelector('#rpgFogDungeon');
    if(!target.isConnected||!shade||!sight||sight.getAttribute('data-dungeon-active')!=='true'||!defs||!(width>0&&height>0)){old?.remove();defs?.querySelectorAll('[id^="rpgFogDungeon"]').forEach(n=>n.remove());return;}
    const paths=Array.from(sight.children).map(n=>n.getAttribute('d')||'').filter(Boolean),key=JSON.stringify([width,height,paths]);
    if(old?.getAttribute('data-cache')===key)return;
    old?.remove();defs.querySelectorAll('[id^="rpgFogDungeon"]').forEach(n=>n.remove());
    const make=(tag,attrs)=>{const n=doc.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
    const blur=make('filter',{id:'rpgFogDungeonEdge',x:'-25%',y:'-25%',width:'150%',height:'150%'});
    blur.append(make('feTurbulence',{type:'fractalNoise',baseFrequency:'.022 .031',numOctaves:2,seed:13,result:'noise'}),make('feDisplacementMap',{in:'SourceGraphic',in2:'noise',scale:20,xChannelSelector:'R',yChannelSelector:'G'}),make('feGaussianBlur',{stdDeviation:'9'}));defs.append(blur);
    const cloud=make('filter',{id:'rpgFogDungeonCloud',x:'0%',y:'0%',width:'100%',height:'100%','color-interpolation-filters':'sRGB'});
    cloud.append(make('feTurbulence',{type:'fractalNoise',baseFrequency:'.016 .022',numOctaves:3,seed:17,result:'noise'}),make('feColorMatrix',{in:'noise',type:'matrix',values:'0 0 0 0 .18  0 0 0 0 .19  0 0 0 0 .21  1.6 0 0 0 -.55'}));defs.append(cloud);
    const decor=make('g',{id:'rpgFogDungeon','data-cache':key,'pointer-events':'none'});
    // Blurring a dark stroke only darkens pixels; it never uncovers secret map art.
    if(paths.length){const fringe=make('g',{filter:'url(#rpgFogDungeonEdge)',opacity:'.96'}),masked=make('g',{mask:'url(#dungeonGmMask)'});masked.append(make('rect',{x:0,y:0,width,height,fill:'#08090b'}));fringe.append(masked);decor.append(fringe);}
    const hidden=make('g',{mask:'url(#dungeonGmMask)'});
    hidden.append(make('rect',{x:0,y:0,width,height,fill:'#15171b',filter:'url(#rpgFogDungeonCloud)',opacity:'.85'}));decor.append(hidden);
    shade.after(decor);
  }
  function syncMap(source,target){
    const paper=source.querySelector('#mapPaper');
    const width=Number(paper?.getAttribute('width')),height=Number(paper?.getAttribute('height'));
    const base=width>0&&height>0?[0,0,width,height]:String(source.getAttribute('viewBox')||'').split(/\s+/).map(Number);
    if(base.length===4&&base.every(Number.isFinite)&&base[2]>0&&base[3]>0){
      if(target.isConnected){setView(target,base);attachViewerCamera(target);}
      else target.setAttribute('viewBox',base.join(' '));
    }
    const savedDecor=target.querySelector('#rpgFogDecor');
    copyChildren(source,target);
    const sight=target.querySelector('#dungeonSightClip'),content=target.querySelector('#dungeonViewContent'),backdrop=target.querySelector('#dungeonBackdrop');
    const dynamic=sight?.getAttribute('data-dungeon-active')==='true';
    if(content){if(dynamic)content.setAttribute('clip-path','url(#dungeonSightClip)');else content.removeAttribute('clip-path');}
    if(backdrop)backdrop.setAttribute('visibility',dynamic?'visible':'hidden');
    // An opaque second layer protects unseen floor even if SVG clipping behaves differently in the viewer.
    const shade=target.querySelector('#dungeonShade'),mask=target.querySelector('#dungeonGmMask');
    if(shade){shade.setAttribute('visibility',dynamic?'visible':'hidden');shade.setAttribute('opacity','1');shade.setAttribute('fill','#08090b');if(dynamic&&mask)shade.setAttribute('mask','url(#dungeonGmMask)');else shade.removeAttribute('mask');}
    if(dynamic&&content&&(!sight?.children.length||!mask))content.setAttribute('visibility','hidden');else if(content)content.removeAttribute('visibility');
    dungeonFog(target,shade,sight,width,height);
    if(width>0&&height>0){const clip=target.querySelector('#mapClipShape');if(clip)clip.setAttribute('d','M0 0H'+width+'V'+height+'H0Z');const grid=target.querySelector('#gridPatternLines');if(grid)grid.setAttribute('stroke-width','.7');}
    if(!target.querySelector('#fogLayer')){savedDecor?.remove();return;}
    // Keep a solid mask; animate only decorative clouds above it.
    const fog=target.querySelector('#fogLayer'),d=fog.getAttribute('d')||'';
    if(!d||!target.isConnected){savedDecor?.remove();return;}
    const tone=Math.max(0,Math.min(100,Number(fog.getAttribute('data-fog-tone')||0))),alpha=Math.max(0,Math.min(100,Number(fog.getAttribute('data-fog-opacity')??100)))/100;
    if(alpha===0){savedDecor?.remove();return;}
    const edgeColor='rgb('+Array(3).fill(Math.round(tone*2.55)).join(',')+')';
    const smokeShade=Math.min(1,.19+tone*.0081),matrix='0 0 0 0 '+smokeShade+'  0 0 0 0 '+smokeShade+'  0 0 0 0 '+smokeShade+'  2.3 0 0 0 -0.95';
    let defs=target.querySelector('defs');
    if(!defs){defs=target.ownerDocument.createElementNS(NS,'defs');target.prepend(defs);}
    const mobile=target.ownerDocument.defaultView?.matchMedia('(pointer: coarse)').matches||/Android|iPhone|iPad/i.test(target.ownerDocument.defaultView?.navigator.userAgent||'');
    if(mobile){
      const key=[d,tone,alpha,width,height].join('|');
      if(savedDecor?.getAttribute('data-cache')===key)return;
      savedDecor?.remove();
      renderMobileFog(target,fog,d,tone,alpha,width,height,key);
      return;
    }
    if(savedDecor){
      const key=[d,tone,alpha].join('|');
      if(savedDecor.getAttribute('data-cache')===key)return;
      savedDecor.setAttribute('data-cache',key);
      for(const p of savedDecor.children)if(p.getAttribute('d')!==d)p.setAttribute('d',d);
      savedDecor.setAttribute('opacity',String(alpha));
      const e=savedDecor.querySelector('#rpgFogEdge');e.setAttribute('fill',edgeColor);e.setAttribute('stroke',edgeColor);
      defs.querySelector('#rpgFogSmoke feColorMatrix')?.setAttribute('values',matrix);return;
    }
    for(const n of defs.querySelectorAll('[id^="rpgFog"]'))if(!n.id.startsWith('rpgFogDungeon'))n.remove();
    const make=(tag,attrs)=>{const n=target.ownerDocument.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;};
    // Fractal smoke, no tiled circles or visible cell outlines.
    const filter=make('filter',{id:'rpgFogSmoke',x:'-35%',y:'-35%',width:'170%',height:'170%','color-interpolation-filters':'sRGB'});
    const noise=make('feTurbulence',{type:'fractalNoise',baseFrequency:'.012 .018',numOctaves:'4',seed:'19',result:'noise'});
    noise.append(make('animate',{attributeName:'baseFrequency',values:'.012 .018;.017 .012;.012 .018',dur:'19s',repeatCount:'indefinite'}));
    filter.append(noise,make('feColorMatrix',{in:'noise',type:'matrix',values:matrix,result:'smoke'}),make('feGaussianBlur',{in:'SourceAlpha',stdDeviation:'18',result:'soft'}),make('feComposite',{in:'smoke',in2:'soft',operator:'in'}));
    defs.append(filter);
    const edge=make('filter',{id:'rpgFogEdgeFilter',x:'-40%',y:'-40%',width:'180%',height:'180%','color-interpolation-filters':'sRGB'});
    const turbulence=make('feTurbulence',{type:'fractalNoise',baseFrequency:'.018 .024',numOctaves:'3',seed:'8',result:'noise'});
    turbulence.append(make('animate',{attributeName:'baseFrequency',values:'.018 .024;.025 .016;.018 .024',dur:'14s',repeatCount:'indefinite'}));
    edge.append(turbulence,make('feDisplacementMap',{in:'SourceGraphic',in2:'noise',scale:'36',xChannelSelector:'R',yChannelSelector:'G'}),make('feGaussianBlur',{stdDeviation:'11'}));
    defs.append(edge);
    const decor=make('g',{id:'rpgFogDecor','pointer-events':'none',opacity:alpha,'data-cache':[d,tone,alpha].join('|')});
    // The opaque interior is retained; only the outward fringe is feathered.
    decor.append(make('path',{id:'rpgFogEdge',d,fill:edgeColor,'fill-rule':'evenodd',stroke:edgeColor,'stroke-width':'44',filter:'url(#rpgFogEdgeFilter)',opacity:'.94'}),make('path',{id:'rpgFogDriftA',d,fill:'#000','fill-rule':'evenodd',stroke:'#000','stroke-width':'34',filter:'url(#rpgFogSmoke)'}));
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
  if(typeof module!=='undefined'&&module.exports){module.exports={syncMap,copyChildren,safeImage,cameraWindow};return;}
  root.RPGMapProjection={syncMap,copyChildren,safeImage,resetCamera:target=>cameras.delete(target)};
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
