const test=require('node:test'),assert=require('node:assert/strict');
const {clean,polygon,contains,blocked,path,insertDoor,snapDoor,sealSegments,roomTopology,roomAt,doorNear,roomVisibility,visibleIn,roomPath}=require('../js/tracker-dungeon-geometry.js');
const p=(x,y)=>({x,y}),wall=(id,a,b)=>({id,kind:'wall',open:false,a,b}),door=(id,a,b,open=false)=>({id,kind:'door',open,a,b});
test('legacy scenario keeps dynamic dungeon disabled with default 18m range',()=>{assert.deepEqual(clean(),{enabled:false,segments:[],facing:{},range:18});});
test('90 degree directional vision respects range in both directions',()=>{const east=polygon(p(0,0),0,12,[]);assert.equal(contains(east,p(11,0)),true);assert.equal(contains(east,p(13,0)),false);assert.equal(contains(east,p(2,3)),false);assert.equal(contains(east,p(-1,0)),false);const north=polygon(p(0,0),-Math.PI/2,12,[]);assert.equal(contains(north,p(0,-11)),true);assert.equal(contains(north,p(11,0)),false);});
test('off-grid walls block vision exactly at the continuous segment rather than at cell edges',()=>{const w=wall('w',p(3.37,-20),p(3.37,20)),poly=polygon(p(0,0),0,12,[w]);assert.equal(contains(poly,p(3.36,0)),true);assert.equal(contains(poly,p(3.38,0)),false);assert.equal(contains(poly,p(4,2)),false);assert.equal(blocked(p(3,0),p(4,0),[w]),true);});
test('closed door seals a wall and opening it reveals only the doorway cone',()=>{const left=wall('a',p(4,-8),p(4,-1)),right=wall('b',p(4,1),p(4,8)),d=door('d',p(4,-1),p(4,1));let poly=polygon(p(0,0),0,12,[left,right,d]);assert.equal(contains(poly,p(8,0)),false);assert.equal(blocked(p(3,0),p(5,0),[left,right,d]),true);d.open=true;poly=polygon(p(0,0),0,12,[left,right,d]);assert.equal(contains(poly,p(8,0)),true);assert.equal(contains(poly,p(8,4)),false);assert.equal(blocked(p(3,0),p(5,0),[left,right,d]),false);});
test('drawing a nearly aligned door across an existing wall creates an exact opening',()=>{const w=wall('w',p(4,-5),p(4,5)),d=door('d',p(4.03,-1),p(4.03,1));const segments=insertDoor([w],d,()=> 'w2');assert.equal(segments.length,3);const actual=segments.find(v=>v.kind==='door');assert.deepEqual(actual.a,p(4,-1));assert.deepEqual(actual.b,p(4,1));assert.equal(blocked(p(3,0),p(5,0),segments),true);actual.open=true;assert.equal(blocked(p(3,0),p(5,0),segments),false);assert.equal(blocked(p(3,3),p(5,3),segments),true);});
test('wall corner cannot be crossed and an intersecting diagonal occludes sight',()=>{const a=wall('a',p(4,-5),p(4,0)),b=wall('b',p(4,0),p(9,5));assert.equal(blocked(p(3,-1),p(5,1),[a,b]),true);const poly=polygon(p(0,0),0,12,[a,b]);assert.equal(contains(poly,p(8,2)),false);});
test('several player cones can share visibility without XOR cancellation',()=>{const polys=[polygon(p(0,0),0,12,[]),polygon(p(2,1),0,12,[])];assert.equal(polys.every(poly=>contains(poly,p(5,1))),true);assert.equal(polys.some(poly=>contains(poly,p(5,1))),true);assert.ok(polys.map(poly=>path(poly,48)).join(' ').startsWith('M'));});
test('scenario snapshot normalization retains doors, coordinates, range and facing',()=>{const value={enabled:true,segments:[door('d',p(1.25,2),p(4.75,2),true)],facing:{hero:0.5},range:18};const result=clean(JSON.parse(JSON.stringify(value)));assert.deepEqual(result,value);assert.equal(clean({segments:[wall('bad',p(1,1),p(1,1))]}).segments.length,0);});

test('whole occupied room is visible regardless of facing or distance; closed door hides adjacent room',()=>{
 const d=door('d',p(5,4.5),p(5,5.5)),segments=[wall('a',p(5,0),d.a),d,wall('b',d.b,p(5,10))];
 const rooms=roomTopology(10,10,segments);assert.equal(rooms.length,2);
 const view=roomVisibility(rooms,[p(4,5)],segments,12,1);
 assert.equal(visibleIn(view,p(.1,.1)),true);assert.equal(visibleIn(view,p(4.9,9.9)),true);assert.equal(visibleIn(view,p(5.1,5)),false);
 assert.equal(doorNear(p(4,5),d,segments,1),true);assert.equal(doorNear(p(3.99,5),d,segments,1),false);
 d.open=true;const preview=roomVisibility(rooms,[p(4,5)],segments,12,1);
 assert.equal(visibleIn(preview,p(8,5)),true);assert.equal(visibleIn(preview,p(8,9)),false);
 assert.equal(visibleIn(roomVisibility(rooms,[p(6,5)],segments,12,1),p(9.9,9.9)),true);
});
test('nested room stays dark until occupied; disconnected wall loop creates a hole in surrounding floor',()=>{
 const segments=[wall('a',p(2,2),p(8,2)),wall('b',p(8,2),p(8,8)),wall('c',p(8,8),p(2,8)),wall('d',p(2,8),p(2,2))];
 const rooms=roomTopology(10,10,segments),outer=roomAt(rooms,p(1,1)),inner=roomAt(rooms,p(4,4));
 assert.equal(outer.holes.length,1);assert.equal(inner.area,36);assert.equal(visibleIn(roomVisibility(rooms,[p(1,1)],segments,12,1),p(4,4)),false);
 assert.equal(visibleIn(roomVisibility(rooms,[p(1,1),p(4,4)],segments,12,1),p(4,4)),true);
 assert.equal(roomPath(outer,48).split('M').length,3);
});
test('off-grid intersection and map boundary partition rooms; an open incomplete wall does not create a room',()=>{
 const a=wall('a',p(4.3,0),p(4.3,10)),b=wall('b',p(0,6.7),p(10,6.7));const rooms=roomTopology(10,10,[a,b]);assert.equal(rooms.length,4);
 assert.equal(visibleIn(roomVisibility(rooms,[p(2,2)],[a,b],12,1),p(8,8)),false);
 assert.equal(roomTopology(10,10,[wall('short',p(5,1),p(5,9))]).length,1);
});
test('another wall prevents interacting with a nearby door',()=>{
 const d=door('d',p(5,4),p(5,6)),w=wall('w',p(4.6,0),p(4.6,10));assert.equal(doorNear(p(4.2,5),d,[d,w],1),false);
});

test('slightly misaligned wall junctions in a rectangular dungeon are sealed for sight without changing saved geometry',()=>{
 const d=door('door',p(6.1,2.1),p(7,2.1)),segments=[wall('left',p(2,.4),p(2,12)),wall('right',p(11.3,.45),p(11.3,12)),wall('topLeft',p(2.12,2.1),d.a),d,wall('topRight',d.b,p(11.22,2.1)),wall('bottom',p(2.1,11),p(11.2,11.02))];
 const original=JSON.stringify(segments),sealed=sealSegments(14,12,segments),rooms=roomTopology(14,12,sealed);
 assert.equal(JSON.stringify(segments),original);assert.ok(rooms.length>1);
 const view=roomVisibility(rooms,[p(6.5,1.3)],sealed,12,1);
 assert.equal(visibleIn(view,p(6.5,1.3)),true);assert.equal(visibleIn(view,p(6.5,8)),false);assert.equal(visibleIn(view,p(3,9)),false);
 sealed.find(s=>s.id==='door').open=true;
 const preview=roomVisibility(rooms,[p(6.5,1.3)],sealed,12,1);
 assert.equal(visibleIn(preview,p(6.5,8)),true);assert.equal(visibleIn(preview,p(2.2,2.4)),false);
 assert.equal(visibleIn(roomVisibility(rooms,[p(6.5,3)],sealed,12,1),p(3,9)),true);
});
test('incomplete partition falls back to occluded 360 degree sight rather than revealing the entire board',()=>{
 const segments=[wall('short',p(5,1),p(5,9))],rooms=roomTopology(10,10,segments);
 const view=roomVisibility(rooms,[p(3,5)],segments,12,1);
 assert.equal(visibleIn(view,p(2,5)),true);assert.equal(visibleIn(view,p(7,5)),false);
});

test('doors snap to the nearest eligible yellow wall and cannot exist in free space',()=>{
 const walls=[wall('a',p(3,0),p(3,10)),wall('b',p(5,0),p(5,10))],draft=door('d',p(3.5,3),p(3.65,5));
 const snapped=snapDoor(walls,draft);assert.deepEqual(snapped.a,p(3,3));assert.deepEqual(snapped.b,p(3,5));
 const next=insertDoor(walls,draft,()=> 'a2');assert.equal(next.length,4);assert.equal(next.find(s=>s.id==='b'),walls[1]);
 assert.equal(insertDoor(walls,door('far',p(9,3),p(9,5)),()=> 'x'),walls);
 assert.equal(snapDoor([],draft),null);
});
