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
function insertDoor(segments,door,newId,tolerance=.08){
 const result=[];
 // Align a roughly collinear doorway exactly to the wall, eliminating tiny light leaks.
 const raw=sub(door.b,door.a),rawLen=Math.hypot(raw.x,raw.y);
 if(rawLen<EPS)return segments;
 for(const wall of segments){
  if(wall.kind!=='wall')continue;const v=sub(wall.b,wall.a),len=Math.hypot(v.x,v.y);if(len<EPS)continue;
  const axis={x:v.x/len,y:v.y/len},a=sub(door.a,wall.a),b=sub(door.b,wall.a),t0=dot(a,axis),t1=dot(b,axis);
  if(Math.abs(cross(raw,axis))/rawLen>.025||Math.abs(cross(a,axis))>tolerance||Math.abs(cross(b,axis))>tolerance||Math.max(t0,t1)<0||Math.min(t0,t1)>len)continue;
  door={...door,a:{x:wall.a.x+axis.x*t0,y:wall.a.y+axis.y*t0},b:{x:wall.a.x+axis.x*t1,y:wall.a.y+axis.y*t1}};break;
 }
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
function path(poly,size=1){return poly.length>2?'M'+poly.map(p=>[Number((p.x*size).toFixed(4)),Number((p.y*size).toFixed(4))].join(' ')).join('L')+'Z':'';}
const api={clean,closed,distanceToSegment,polygon,contains,blocked,path,insertDoor,MAX,angleDelta};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.RPGDungeon=api;
})(typeof window==='undefined'?globalThis:window);
