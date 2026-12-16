/* Dynamic dungeon visibility. Coordinates are continuous grid units, not cells. */
(function(root){
'use strict';
const EPS=1e-7,TAU=2*Math.PI,MAX=600,HALF=Math.PI/4;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const point=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<1e12&&Math.abs(p.y)<1e12;
const cross=(a,b)=>a.x*b.y-a.y*b.x,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y}),dot=(a,b)=>a.x*b.x+a.y*b.y;
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const closed=s=>s.kind==='wall'||!s.open;
function clean(state){
 const ids=new Set(),segments=(Array.isArray(state?.segments)?state.segments:[]).slice(0,MAX).filter(s=>s&&typeof s.id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(s.id)&&!ids.has(s.id)&&ids.add(s.id)&&['wall','door'].includes(s.kind)&&point(s.a)&&point(s.b)&&Math.hypot(s.a.x-s.b.x,s.a.y-s.b.y)>EPS).map(s=>({id:s.id,kind:s.kind,open:s.kind==='door'&&s.open===true,a:{x:s.a.x,y:s.a.y},b:{x:s.b.x,y:s.b.y}}));
 const facing={};for(const [id,a] of Object.entries(state?.facing||{}))if(/^[A-Za-z0-9_-]{1,160}$/.test(id)&&!['__proto__','constructor','prototype'].includes(id)&&Number.isFinite(a))facing[id]=angleDelta(a,0);
 return {enabled:state?.enabled===true,segments,facing,range:clamp(Number(state?.range)||18,1,120)};
}
function distanceToSegment(p,s){const v=sub(s.b,s.a),w=sub(p,s.a),t=clamp(dot(w,v)/dot(v,v),0,1);return Math.hypot(w.x-v.x*t,w.y-v.y*t);}
function rayHit(o,dir,s,r){
 const v=sub(s.b,s.a),w=sub(s.a,o),den=cross(dir,v);
 if(Math.abs(den)<EPS){if(Math.abs(cross(w,dir))>EPS)return r;const t1=dot(w,dir),t2=dot(sub(s.b,o),dir);if(Math.max(t1,t2)<EPS)return r;return Math.min(r,Math.max(EPS,Math.min(t1,t2)));}
 const t=cross(w,v)/den,u=cross(w,dir)/den;
 return t>=0&&u>=-EPS&&u<=1+EPS?Math.min(r,t):r;
}
function intersect(a,b){
 const v=sub(a.b,a.a),w=sub(b.b,b.a),q=sub(b.a,a.a),den=cross(v,w);if(Math.abs(den)<EPS)return null;
 const t=cross(q,w)/den,u=cross(q,v)/den;
 return t>=0&&t<=1&&u>=0&&u<=1?{x:a.a.x+v.x*t,y:a.a.y+v.y*t}:null;
}
function circleHits(o,r,s){
 const v=sub(s.b,s.a),w=sub(s.a,o),A=dot(v,v),B=2*dot(v,w),C=dot(w,w)-r*r,D=B*B-4*A*C;
 if(D<0||A<EPS)return [];
 return [(-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A)].filter(t=>t>=0&&t<=1).map(t=>({x:s.a.x+v.x*t,y:s.a.y+v.y*t}));
}
function polygon(o,facing,r,segments){
 if(!point(o)||!Number.isFinite(r)||r<=0)return [];
 const blockers=segments.filter(s=>closed(s)&&distanceToSegment(o,s)<=r+EPS),angles=[-HALF,HALF];
 // Uniform samples approximate the circular arc conservatively, endpoint rays retain sharp corners.
 for(let i=1;i<48;i++)angles.push(-HALF+i*2*HALF/48);
 const add=p=>{const d=angleDelta(Math.atan2(p.y-o.y,p.x-o.x),facing);if(Math.abs(d)<=HALF+EPS)for(const e of [-EPS,0,EPS])angles.push(clamp(d+e,-HALF,HALF));};
 for(const s of blockers){add(s.a);add(s.b);for(const p of circleHits(o,r,s))add(p);}
 // At crossing segments, the nearest occluder can change between endpoint rays.
 let crossings=0;for(let i=0;i<blockers.length;i++)for(let j=i+1;j<blockers.length;j++){const p=intersect(blockers[i],blockers[j]);if(p&&Math.hypot(p.x-o.x,p.y-o.y)<=r){if(++crossings>2000)return [];add(p);}}
 angles.sort((a,b)=>a-b);
 const poly=[o];let last=-Infinity;
 for(const a of angles){if(a-last<1e-10)continue;last=a;const angle=facing+a,dir={x:Math.cos(angle),y:Math.sin(angle)};let distance=r;for(const s of blockers)distance=rayHit(o,dir,s,distance);poly.push({x:o.x+dir.x*distance,y:o.y+dir.y*distance});}
 return poly;
}
function contains(poly,p){
 if(poly.length<3)return false;let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i],v=sub(b,a),w=sub(p,a),len=dot(v,v);
  if(len>EPS&&Math.abs(cross(v,w))<=EPS*Math.sqrt(len)&&dot(w,v)>=-EPS&&dot(w,v)<=len+EPS)return true;
  if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)inside=!inside;
 }return inside;
}
function blocked(a,b,segments){
 if(Math.hypot(a.x-b.x,a.y-b.y)<EPS)return false;
 const v=sub(b,a),len=Math.hypot(v.x,v.y),dir={x:v.x/len,y:v.y/len};
 // Endpoint contact blocks movement as well. Parallel near-touching paths do not.
 return segments.some(s=>closed(s)&&(intersect({a,b},s)!==null||rayHit(a,dir,s,len+EPS*10)<=len+EPS));
}
function snapDoor(segments,door,tolerance=1.25){
 const raw=sub(door.b,door.a),length=Math.hypot(raw.x,raw.y);if(length<EPS)return null;
 let best=null,score=Infinity;
 for(const wall of segments){if(wall.kind!=='wall')continue;const v=sub(wall.b,wall.a),len=Math.hypot(v.x,v.y);if(len<EPS)continue;
  const axis={x:v.x/len,y:v.y/len},a=sub(door.a,wall.a),b=sub(door.b,wall.a),t0=dot(a,axis),t1=dot(b,axis);
  const da=distanceToSegment(door.a,wall),db=distanceToSegment(door.b,wall);
  if(Math.max(da,db)>tolerance||Math.abs(t1-t0)<length*.45)continue;
  const lo=clamp(Math.min(t0,t1),0,len),hi=clamp(Math.max(t0,t1),0,len);
  if(hi-lo<.015)continue;
  const cost=(da+db)/2+length*.25*(1-Math.abs(dot(raw,axis))/length);
  if(cost>=score)continue;score=cost;best={...door,a:{x:wall.a.x+axis.x*lo,y:wall.a.y+axis.y*lo},b:{x:wall.a.x+axis.x*hi,y:wall.a.y+axis.y*hi}};
 }
 return best;
}
function insertDoor(segments,door,newId,tolerance=1.25){
 const result=[];door=snapDoor(segments,door,tolerance);if(!door)return segments;
 // Only cut exactly collinear walls, not another parallel wall nearby.
 tolerance=1e-6;
 const d=sub(door.b,door.a),length=Math.hypot(d.x,d.y),unit={x:d.x/length,y:d.y/length};
 for(const s of segments){
  if(s.kind!=='wall'){result.push(s);continue;}
  const v=sub(s.b,s.a),len=Math.hypot(v.x,v.y);
  if(len<EPS||Math.abs(cross(unit,{x:v.x/len,y:v.y/len}))>.025||Math.abs(cross(unit,sub(s.a,door.a)))>tolerance||Math.abs(cross(unit,sub(s.b,door.a)))>tolerance){result.push(s);continue;}
  const t0=dot(sub(door.a,s.a),v)/(len*len),t1=dot(sub(door.b,s.a),v)/(len*len),lo=clamp(Math.min(t0,t1),0,1),hi=clamp(Math.max(t0,t1),0,1);
  if(hi-lo<EPS){result.push(s);continue;}
  const at=t=>({x:s.a.x+v.x*t,y:s.a.y+v.y*t});
  if(lo>EPS)result.push({...s,b:at(lo)});
  if(hi<1-EPS)result.push({...s,id:lo>EPS?newId():s.id,a:at(hi)});
 }
 return [...result,door];
}
// All doors (even open ones) divide rooms. The map boundary completes partitions.
// Close small hand-drawn gaps without changing the saved walls. Only short
// endpoint-to-endpoint or endpoint-to-wall joins are repaired, never door interiors.
function sealSegments(width,height,segments,tolerance=.35){
 const all=segments.map(s=>({...s,a:{...s.a},b:{...s.b}})),joins=[];
 const boundary=[{a:{x:0,y:0},b:{x:width,y:0}},{a:{x:width,y:0},b:{x:width,y:height}},{a:{x:width,y:height},b:{x:0,y:height}},{a:{x:0,y:height},b:{x:0,y:0}}];
 const edges=[...all,...boundary];
 for(let i=0;i<all.length;i++)for(const side of ['a','b']){
  const a=all[i][side];let best=null,dist=tolerance;
  for(const e of edges){
   if(e===all[i])continue;
   const v=sub(e.b,e.a),len=dot(v,v);if(len<EPS)continue;
   const t=clamp(dot(sub(a,e.a),v)/len,0,1),q={x:e.a.x+v.x*t,y:e.a.y+v.y*t},d=Math.hypot(q.x-a.x,q.y-a.y);
   if(d<dist){best=q;dist=d;}
  }
  if(best&&dist>EPS)joins.push({id:'join_'+i+'_'+side,kind:'wall',open:false,a,b:best});
 }
 return [...all,...joins];
}
function roomTopology(width,height,segments){
 if(!(width>0&&height>0))return [];
 const p=(x,y)=>({x,y}),corners=[p(0,0),p(width,0),p(width,height),p(0,height)];
 const edges=corners.map((a,i)=>({a,b:corners[(i+1)%4]}));
 // Clip each segment to the board. Splitting at crossings makes T-junctions valid.
 for(const s of segments){
  let lo=0,hi=1;const v=sub(s.b,s.a);
  for(const [a,b] of [[-v.x,s.a.x],[v.x,width-s.a.x],[-v.y,s.a.y],[v.y,height-s.a.y]]){
   if(Math.abs(a)<EPS){if(b<0){lo=1;hi=0;break;}}else if(a<0)lo=Math.max(lo,b/a);else hi=Math.min(hi,b/a);
  }
  if(hi-lo>EPS)edges.push({a:p(s.a.x+v.x*lo,s.a.y+v.y*lo),b:p(s.a.x+v.x*hi,s.a.y+v.y*hi)});
 }
 const cuts=edges.map(()=>[0,1]),param=(p,e)=>{const v=sub(e.b,e.a);return dot(sub(p,e.a),v)/dot(v,v);};
 for(let i=0;i<edges.length;i++)for(let j=i+1;j<edges.length;j++){
  const a=edges[i],b=edges[j],hit=intersect(a,b);
  if(hit){cuts[i].push(clamp(param(hit,a),0,1));cuts[j].push(clamp(param(hit,b),0,1));}
  else for(const [e,k,f,l] of [[a,i,b,j],[b,j,a,i]])for(const pt of [e.a,e.b])if(distanceToSegment(pt,f)<EPS){cuts[l].push(clamp(param(pt,f),0,1));}
 }
 const vertices=new Map(),links=new Set(),key=p=>Math.round(p.x*1e6)+','+Math.round(p.y*1e6);
 function vertex(p){const k=key(p);if(!vertices.has(k))vertices.set(k,{p,out:[]});return vertices.get(k);}
 for(let i=0;i<edges.length;i++){const e=edges[i],v=sub(e.b,e.a),t=cuts[i].sort((a,b)=>a-b);
  for(let j=1;j<t.length;j++){if(t[j]-t[j-1]<EPS)continue;
   const a=vertex(p(e.a.x+v.x*t[j-1],e.a.y+v.y*t[j-1])),b=vertex(p(e.a.x+v.x*t[j],e.a.y+v.y*t[j]));
   if(a===b)continue;const k=[key(a.p),key(b.p)].sort().join('|');if(links.has(k))continue;links.add(k);
   const x={from:a,to:b},y={from:b,to:a};x.rev=y;y.rev=x;a.out.push(x);b.out.push(y);
  }
  if(links.size>16000)return [];
 }
 for(const v of vertices.values())v.out.sort((a,b)=>Math.atan2(a.to.p.y-v.p.y,a.to.p.x-v.p.x)-Math.atan2(b.to.p.y-v.p.y,b.to.p.x-v.p.x));
 const faces=[];
 for(const v of vertices.values())for(const start of v.out){if(start.seen)continue;const poly=[];let e=start;
  do{if(e.seen)break;e.seen=true;poly.push(e.from.p);const out=e.to.out;e=out[(out.indexOf(e.rev)+out.length-1)%out.length];}while(e!==start&&poly.length<=links.size*2);
  const area=poly.reduce((n,a,i)=>n+cross(a,poly[(i+1)%poly.length]),0)/2;
  if(e===start&&area>EPS)faces.push({poly,area,holes:[]});
 }
 // Disconnected closed loops form holes in the containing face.
 faces.sort((a,b)=>a.area-b.area);
 for(let i=0;i<faces.length;i++){const child=faces[i];for(let j=i+1;j<faces.length;j++){const parent=faces[j];
   if(child.poly.every(pt=>contains(parent.poly,pt))&&child.poly.some((pt,k)=>{const next=child.poly[(k+1)%child.poly.length],mid=p((pt.x+next.x)/2,(pt.y+next.y)/2);return !parent.poly.some((a,l)=>distanceToSegment(mid,{a,b:parent.poly[(l+1)%parent.poly.length]})<EPS);})) {parent.holes.push(child.poly);break;}
 }}
 return faces;
}
function roomAt(rooms,p){return rooms.find(room=>contains(room.poly,p)&&!room.holes.some(h=>contains(h,p)))||null;}
function doorNear(p,door,segments,range){
 if(distanceToSegment(p,door)>range+EPS)return false;
 const v=sub(door.b,door.a),t=clamp(dot(sub(p,door.a),v)/dot(v,v),0,1),q={x:door.a.x+v.x*t,y:door.a.y+v.y*t};
 return !blocked(p,q,segments.filter(s=>s!==door&&s.id!==door.id));
}
function roomVisibility(rooms,players,segments,range,near){
 const occupied=new Set(),previews=[];
 const incomplete=rooms.length===1&&segments.some(s=>s.kind==='wall');
 for(const p of players){
  const room=roomAt(rooms,p);if(room&&!incomplete)occupied.add(room);
  if(incomplete){for(let i=0;i<4;i++){const poly=polygon(p,i*Math.PI/2,range,segments);if(poly.length>2)previews.push(poly);}}
  for(const door of segments)if(door.kind==='door'&&door.open&&doorNear(p,door,segments,near)){
   const mid={x:(door.a.x+door.b.x)/2,y:(door.a.y+door.b.y)/2};
   const poly=polygon(p,Math.atan2(mid.y-p.y,mid.x-p.x),range,segments);
   if(poly.length>2)previews.push(poly);
  }
 }
 return {rooms:[...occupied],previews};
}
function roomPath(room,size){return path(room.poly,size)+room.holes.map(h=>path([...h].reverse(),size)).join(' ');}
function visibleIn(view,p){return !!roomAt(view.rooms,p)||view.previews.some(poly=>contains(poly,p));}
function path(poly,size=1){return poly.length>2?'M'+poly.map(p=>[Number((p.x*size).toFixed(4)),Number((p.y*size).toFixed(4))].join(' ')).join('L')+'Z':'';}
const api={clean,closed,distanceToSegment,polygon,contains,blocked,path,insertDoor,snapDoor,sealSegments,roomTopology,roomAt,doorNear,roomVisibility,roomPath,visibleIn,MAX,angleDelta};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RPGDungeon=api;
})(typeof window==='undefined'?globalThis:window);
