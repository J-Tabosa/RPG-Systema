/* Independent, read-only camera shared by the local and online map viewers. */
(function(){
  'use strict';
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function cameraFrame(board,viewport,state){
    const {w,h}=viewport, bx=board.x, by=board.y;
    const fit=Math.min(w/board.w,h/board.h), cover=Math.max(w/board.w,h/board.h);
    const scale=(state.mode==='fit'?fit:cover)*state.zoom;
    const width=w/scale,height=h/scale;
    const x=width>=board.w?bx+(board.w-width)/2:clamp(state.x-width/2,bx,bx+board.w-width);
    const y=height>=board.h?by+(board.h-height)/2:clamp(state.y-height/2,by,by+board.h-height);
    return {x,y,width,height,scale};
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={cameraFrame};return;}
  const svg=document.getElementById('tvMap'),zoomIn=document.getElementById('viewZoomIn'),zoomOut=document.getElementById('viewZoomOut'),mode=document.getElementById('viewMode'),home=document.getElementById('viewHome');
  const pointers=new Map(),state={mode:'cover',zoom:1,x:0,y:0};
  let board=null, frame=null, pending=false;
  const mapViewport=()=>({w:svg.clientWidth,h:svg.clientHeight});
  function draw(){
    if(!board)return;
    const viewport=mapViewport();if(!viewport.w||!viewport.h)return;
    frame=cameraFrame(board,viewport,state);
    const view=[frame.x,frame.y,frame.width,frame.height].join(' ');
    if(svg.getAttribute('viewBox')!==view)svg.setAttribute('viewBox',view);
    state.x=frame.x+frame.width/2;state.y=frame.y+frame.height/2;
    zoomOut.disabled=state.zoom<=1;zoomIn.disabled=state.zoom>=8;
    const fill=state.mode==='cover';mode.textContent=fill?'Ver mapa inteiro':'Preencher tela';
  }
  function center(){
    if(!board)return;
    state.zoom=1;state.x=board.x+board.w/2;state.y=board.y+board.h/2;draw();
  }
  function sync(){
    const paper=svg.querySelector('#mapPaper');
    if(!paper){board=null;frame=null;pointers.clear();svg.removeAttribute('viewBox');return;}
    const value=(key,fallback)=>Number(paper.getAttribute(key)??fallback);
    const next={x:value('x',0),y:value('y',0),w:value('width',0),h:value('height',0)};
    if(!Object.values(next).every(Number.isFinite)||next.w<=0||next.h<=0)return;
    if(!board||Object.keys(next).some(key=>next[key]!==board[key])){board=next;center();}
    else draw();
  }
  // An event handles each frame from current hosts. Legacy clients may still
  // write a viewBox directly; reapply the local camera if they do.
  function schedule(){
    if(pending)return;pending=true;
    requestAnimationFrame(()=>{pending=false;sync();});
  }
  svg.addEventListener('rpg-map-frame',schedule);
  new MutationObserver(changes=>{
    if(changes.some(change=>change.type==='childList')||!frame||svg.getAttribute('viewBox')!==[frame.x,frame.y,frame.width,frame.height].join(' '))schedule();
  }).observe(svg,{childList:true,subtree:true,attributes:true,attributeFilter:['viewBox']});
  if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(svg);
  else window.addEventListener('resize',draw);
  function changeZoom(factor,oldX,oldY,newX=oldX,newY=oldY){
    if(!frame)return;
    const v=mapViewport(),r=svg.getBoundingClientRect();
    const fromX=(oldX??r.left+v.w/2)-r.left,fromY=(oldY??r.top+v.h/2)-r.top;
    const toX=(newX??r.left+v.w/2)-r.left,toY=(newY??r.top+v.h/2)-r.top;
    const next=clamp(state.zoom*factor,1,8),scale=frame.scale*next/state.zoom;
    state.x=frame.x+fromX/frame.scale+(v.w/2-toX)/scale;
    state.y=frame.y+fromY/frame.scale+(v.h/2-toY)/scale;
    state.zoom=next;draw();
  }
  function pan(dx,dy){
    if(!frame)return;
    state.x+=dx/frame.scale;state.y+=dy/frame.scale;draw();
  }
  zoomIn.addEventListener('click',()=>changeZoom(1.25));
  zoomOut.addEventListener('click',()=>changeZoom(.8));
  mode.addEventListener('click',()=>{state.mode=state.mode==='cover'?'fit':'cover';center();});
  home.addEventListener('click',center);
  svg.addEventListener('wheel',e=>{
    if(!frame)return;e.preventDefault();
    const d=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?svg.clientHeight:1);
    changeZoom(Math.exp(clamp(-d/550,-1,1)),e.clientX,e.clientY);
  },{passive:false});
  const point=e=>({x:e.clientX,y:e.clientY});
  const pair=()=>{
    const [a,b]=pointers.values();
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};
  };
  svg.addEventListener('pointerdown',e=>{
    if(!frame||e.button!==0||pointers.size>=2)return;
    svg.setPointerCapture(e.pointerId);pointers.set(e.pointerId,point(e));svg.classList.add('panning');
  });
  svg.addEventListener('pointermove',e=>{
    const old=pointers.get(e.pointerId);if(!old)return;
    const before=pointers.size===2?pair():null,next=point(e);pointers.set(e.pointerId,next);
    if(before){const after=pair();changeZoom(after.d/before.d,before.x,before.y,after.x,after.y);}
    else pan(old.x-next.x,old.y-next.y);
  });
  function end(e){pointers.delete(e.pointerId);if(!pointers.size)svg.classList.remove('panning');}
  for(const name of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(name,end);
  document.addEventListener('keydown',e=>{
    if(!frame||e.altKey||e.ctrlKey||e.metaKey||e.target.matches?.('input,textarea,select,[contenteditable]'))return;
    const actions={'+':()=>changeZoom(1.25),'=':()=>changeZoom(1.25),'-':()=>changeZoom(.8),'0':center,
      ArrowLeft:()=>pan(-65,0),ArrowRight:()=>pan(65,0),ArrowUp:()=>pan(0,-65),ArrowDown:()=>pan(0,65)};
    // Keep arrow-key spatial navigation available to TV remotes when a button is focused.
    if(e.target.closest?.('button')&&e.key.startsWith('Arrow'))return;
    if(Object.hasOwn(actions,e.key)){e.preventDefault();actions[e.key]();}
  });
  schedule();
})();
