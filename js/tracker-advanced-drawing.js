/* Free map annotations, independent of spells, resources and combatants. */
(function(){
  'use strict';
  const shapes=new Set(['ruler','circle','rect','cone']);
  function geometry(a,b,kind){
    const dx=b.x-a.x,dy=b.y-a.y,r=Math.hypot(dx,dy);
    if(kind==='circle')return {tag:'circle',attrs:{cx:a.x,cy:a.y,r},measure:[r]};
    if(kind==='rect')return {tag:'rect',attrs:{x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),width:Math.abs(dx),height:Math.abs(dy)},measure:[Math.abs(dx),Math.abs(dy)]};
    if(kind==='cone'){
      const angle=Math.atan2(dy,dx),x1=a.x+r*Math.cos(angle-Math.PI/4),y1=a.y+r*Math.sin(angle-Math.PI/4),x2=a.x+r*Math.cos(angle+Math.PI/4),y2=a.y+r*Math.sin(angle+Math.PI/4);
      return {tag:'path',attrs:{d:'M'+a.x+' '+a.y+'L'+x1+' '+y1+'A'+r+' '+r+' 0 0 1 '+x2+' '+y2+'Z'},measure:[r]};
    }
    return {tag:'line',attrs:{x1:a.x,y1:a.y,x2:b.x,y2:b.y},measure:[r]};
  }
  function exactEndpoint(a,b,kind,length,height){
    const dx=b.x-a.x,dy=b.y-a.y,angle=Math.hypot(dx,dy)>1e-8?Math.atan2(dy,dx):0;
    return kind==='rect'?{x:a.x+(dx<0?-length:length),y:a.y+(dy<0?-height:height)}:{x:a.x+length*Math.cos(angle),y:a.y+length*Math.sin(angle)};
  }
  const validPoint=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<=Number.MAX_SAFE_INTEGER/12&&Math.abs(p.y)<=Number.MAX_SAFE_INTEGER/12;
  function sanitize(entries){
    if(!Array.isArray(entries))return [];
    return entries.slice(0,150).filter(z=>z&&shapes.has(z.kind)&&validPoint(z.a)&&validPoint(z.b)&&/^#[0-9a-f]{6}$/i.test(z.color)).map(z=>({kind:z.kind,color:z.color,a:{x:z.a.x,y:z.a.y},b:{x:z.b.x,y:z.b.y}}));
  }
  if(typeof module!=='undefined'&&module.exports){module.exports={geometry,sanitize,exactEndpoint};return;}
  const map=window.AdvancedMap,spells=window.AdvancedSpells,el=id=>document.getElementById(id),NS='http://www.w3.org/2000/svg';
  if(!map||!el('manualAreaLayer'))return;
  const root=el('manualAreaLayer'),previewLayer=el('manualPreviewLayer'),areas=[];
  let draft=null,measurement=null,lastSize='',raf=0;
  const node=(tag,attrs={})=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,String(v));return n;};
  const toGrid=p=>({x:p.x/map.settings.size,y:p.y/map.settings.size});
  const toWorld=p=>({x:p.x*map.settings.size,y:p.y*map.settings.size});
  function bounded(p){const b=map.bounds();return {x:Math.max(0,Math.min(b.w,p.x)),y:Math.max(0,Math.min(b.h,p.y))};}
  const fmt=v=>Number(v.toFixed(2)).toLocaleString('pt-BR');
  function renderOne(z){
    const a=toWorld(z.a),b=toWorld(z.b),g=geometry(a,b,z.kind),group=node('g');
    const width=Math.max(1.5,map.settings.size*.045),font=Math.max(10,map.settings.size*.26);
    group.append(node(g.tag,{...g.attrs,fill:z.kind==='ruler'?'none':z.color,'fill-opacity':.21,stroke:z.color,'stroke-width':width,'stroke-linejoin':'round','stroke-linecap':'round'}));
    if(z.kind==='ruler')for(const p of [a,b])group.append(node('circle',{cx:p.x,cy:p.y,r:width*1.65,fill:z.color}));
    const measures=g.measure.map(n=>fmt(n/map.settings.size*map.settings.meters)+' m');
    const t=node('text',{x:(a.x+b.x)/2,y:(a.y+b.y)/2-font*.6,'text-anchor':'middle','font-size':font,'font-weight':'bold',fill:'#fff',stroke:'#111','stroke-width':Math.max(2,font*.17),'paint-order':'stroke'});
    t.textContent=(z.kind==='circle'?'Raio ':z.kind==='cone'?'90° · ':'')+measures.join(' × ')+(z.kind==='circle'?' · Ø '+fmt(2*g.measure[0]/map.settings.size*map.settings.meters)+' m':'');group.append(t);return group;
  }
  function redraw(){root.replaceChildren(...areas.map(renderOne));lastSize=[map.settings.size,map.settings.meters].join(':');el('manualCount').textContent=areas.length+' área(s)';el('manualUndo').disabled=!areas.length;el('manualClear').disabled=!areas.length;}
  function paintPreview(){raf=0;previewLayer.replaceChildren();if(draft||measurement)previewLayer.append(renderOne(draft||measurement));el('manualPin').disabled=!measurement||!!draft||areas.length>=150;}
  function schedule(){if(!raf)raf=requestAnimationFrame(paintPreview);}
  function cancel(){draft=null;measurement=null;el('manualPin').disabled=true;if(raf)cancelAnimationFrame(raf);raf=0;previewLayer.replaceChildren();}
  function start(p){
    if(!p)return false;
    const b=map.bounds();if(p.x<0||p.y<0||p.x>b.w||p.y>b.h)return false;
    const a=toGrid(p),kind=el('manualShape').value,color=el('manualColor').value;
    measurement=null;draft={a,b:{...a},kind:shapes.has(kind)?kind:'ruler',color:/^#[0-9a-f]{6}$/i.test(color)?color:'#45b8df'};
    if(el('manualExact').checked){
      const length=Number(el('manualLength').value),height=Number(el('manualHeight').value);
      if(!Number.isFinite(length)||length<=0||length>100000||(kind==='rect'&&(!Number.isFinite(height)||height<=0||height>100000))){draft=null;el('mapStatus').textContent='Informe dimensões válidas em metros.';return false;}
      draft.length=length/map.settings.meters;draft.height=height/map.settings.meters;draft.b=exactEndpoint(a,a,draft.kind,draft.length,draft.height);
    }
    schedule();return true;
  }
  function preview(p){if(draft){const b=toGrid(bounded(p));draft.b=draft.length?exactEndpoint(draft.a,b,draft.kind,draft.length,draft.height):b;schedule();}}
  function finish(p){if(!draft)return;preview(p);const z=draft;draft=null;measurement=Math.hypot(z.a.x-z.b.x,z.a.y-z.b.y)>1e-8?z:null;schedule();}
  function cancelGesture(){if(draft){draft=null;schedule();}}
  function controls(){const exact=el('manualExact').checked,kind=el('manualShape').value;el('manualLength').disabled=!exact;el('manualHeight').disabled=!exact||kind!=='rect';el('manualLengthLabel').firstChild.textContent=kind==='circle'?'Raio (m) ':kind==='rect'?'Largura (m) ':'Comprimento (m) ';el('manualHeightLabel').hidden=kind!=='rect';}
  for(const id of ['manualExact','manualShape'])el(id).addEventListener('change',()=>{cancel();controls();});
  for(const id of ['manualLength','manualHeight'])el(id).addEventListener('input',()=>{if(!measurement||!el('manualExact').checked)return;const length=Number(el('manualLength').value),height=Number(el('manualHeight').value);if(!(length>0&&length<=100000)||measurement.kind==='rect'&&!(height>0&&height<=100000))return;measurement.b=exactEndpoint(measurement.a,measurement.b,measurement.kind,length/map.settings.meters,height/map.settings.meters);schedule();});
  el('manualColor').addEventListener('input',()=>{if(measurement){measurement.color=el('manualColor').value;schedule();}});
  el('manualPin').addEventListener('click',()=>{if(measurement&&areas.length<150){areas.push(...sanitize([measurement]));cancel();redraw();}});
  el('manualDismiss').addEventListener('click',cancel);
  controls();
  function activate(mode){spells?.cancelCast();spells?.setCover(false);map.setAlign(false);map.setTool(map.tool===mode?'move':mode);}
  el('mapManual').addEventListener('click',()=>activate('manual'));
  el('mapGroup').addEventListener('click',()=>activate('group'));
  el('manualUndo').addEventListener('click',()=>{areas.pop();redraw();});
  el('manualClear').addEventListener('click',()=>{if(confirm('Apagar todas as marcações manuais?')){areas.length=0;cancel();redraw();}});
  el('gridMeters').addEventListener('change',()=>{redraw();schedule();});
  window.addEventListener('advanced-map-view',()=>{if(lastSize!==[map.settings.size,map.settings.meters].join(':')){redraw();schedule();}});
  const prevReset=resetCombat;resetCombat=function(){cancel();areas.length=0;redraw();prevReset();};
  window.AdvancedDrawing={start,preview,finish,cancel,cancelGesture,snapshot:()=>sanitize(areas),restore(state){cancel();areas.splice(0,areas.length,...sanitize(state));redraw();}};
  redraw();
})();