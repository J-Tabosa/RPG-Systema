const test=require('node:test'),assert=require('node:assert/strict');
const {combinedFogPath,cellContours}=require('../js/tracker-advanced.js');
const geo=require('../js/tracker-dungeon-geometry.js');
const grid={cols:4,rows:3,size:48,type:'square'},bounds=()=>({w:192,h:144}),shape=()=>{throw Error('cell shape should not be used');};
function fog(manual,all,visible){return combinedFogPath(grid,new Set(manual),all,visible===null?null:new Set(visible),shape,bounds);}
function polys(d){return d.split('M').slice(1).map(v=>v.replace(/Z/g,'').split('L').map(s=>{const [x,y]=s.trim().split(/\s+/).map(Number);return {x,y};}));}
function inside(d,x,y){let value=false;for(const p of polys(d.replace('M0 0H192V144H0Z','M0 0L192 0L192 144L0 144Z')))if(geo.contains(p,{x,y}))value=!value;return value;}
test('manual fog without dungeon is unchanged in coverage',()=>{const d=fog(['1,0'],false,null);assert.equal(inside(d,72,24),true);assert.equal(inside(d,24,24),false);});
test('a rectangular occupied room has one contour, not internal row outlines',()=>{const cells=['0,0','1,0','2,0','0,1','1,1','2,1'];const d=fog([],false,cells);assert.equal(polys(d).length,2);assert.equal(polys(cellContours(grid,new Set(cells)))[0].length,4);assert.equal(inside(d,72,48),false);assert.equal(inside(d,168,72),true);});
test('manual paint remains inside the revealed room',()=>{const d=fog(['1,0'],false,['0,0','1,0','2,0']);assert.equal(inside(d,72,24),true);assert.equal(inside(d,24,24),false);});
test('manual erase cannot reveal a cell behind a closed wall',()=>{const d=fog(['0,0','3,1'],true,['0,0']);assert.equal(inside(d,24,24),false);assert.equal(inside(d,168,72),true);});
test('no visible room keeps full fog',()=>assert.equal(fog([],false,[]),'M0 0H192V144H0Z'));
test('diagonal cell contacts and inner holes preserve exact coverage',()=>{for(let bits=0;bits<4096;bits+=13){const cells=new Set();for(let i=0;i<12;i++)if(bits&(1<<i))cells.add(i%4+','+Math.floor(i/4));const d=cellContours(grid,cells);for(let i=0;i<12;i++)assert.equal(inside(d,(i%4+.5)*48,(Math.floor(i/4)+.5)*48),cells.has(i%4+','+Math.floor(i/4)));}});
test('adjacent hexes share no internal edge',()=>{const hex={...grid,type:'hex'},d=cellContours(hex,new Set(['0,0','1,0','0,1']));assert.equal(polys(d).length,1);assert.equal(geo.contains(polys(d)[0],{x:24,y:48/Math.sqrt(3)}),true);});
test('central hall and upper alcove revealed; side rooms and outside hidden',()=>{const p=(x,y)=>({x,y}),segments=[];let n=0;function loop(pts){for(let i=0;i<pts.length;i++)segments.push({id:'w'+(++n),kind:'wall',a:p(...pts[i]),b:p(...pts[(i+1)%pts.length])});}loop([[4,25],[4,9],[8,9],[8,3],[9.5,1],[13,1],[15,3],[15,9],[19,9],[19,25]]);loop([[4,15],[2.5,15],[1,16.5],[1,19],[2.5,21],[4,21]]);loop([[19,15],[21,15],[22,17],[22,19],[20.5,21],[19,21]]);
let seg=geo.insertDoor(segments,{id:'d1',kind:'door',open:false,a:p(4,17),b:p(4,19)},()=> 'w'+(++n));seg=geo.insertDoor(seg,{id:'d2',kind:'door',open:false,a:p(19,17),b:p(19,19)},()=> 'w'+(++n));seg=geo.sealSegments(24,28,seg);const rooms=geo.roomTopology(24,28,seg),view=geo.roomVisibility(rooms,[p(11,12),p(13,14),p(10,15)],seg,12,1);
for(const pt of [p(11,18),p(11,4)])assert.equal(geo.visibleIn(view,pt),true);for(const pt of [p(2,18),p(21,18),p(2,4)])assert.equal(geo.visibleIn(view,pt),false);
seg.find(s=>s.id==='d1').open=true;const preview=geo.roomVisibility(rooms,[p(4.5,18)],seg,12,1);assert.equal(geo.visibleIn(preview,p(2.5,18)),true);assert.equal(geo.visibleIn(preview,p(21,18)),false);
});