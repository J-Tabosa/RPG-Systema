const test=require('node:test');
const assert=require('node:assert/strict');
const {translatedCell,planGroupStep,gridSteps}=require('../js/tracker-advanced.js');
const {geometry,exactEndpoint,sanitize}=require('../js/tracker-advanced-drawing.js');
test('twelve bandits keep their square-grid formation',()=>{
 const members=Array.from({length:12},(_,i)=>['b'+i,{col:i%4+2,row:Math.floor(i/4)+2}]);
 const result=planGroupStep(members,{col:2,row:2},{col:3,row:3},'square',()=>({cost:1.5}));
 assert.equal(result.plan.length,12);for(let i=0;i<12;i++)assert.deepEqual(result.plan[i].next,{col:members[i][1].col+1,row:members[i][1].row+1});
});
test('hex formation keeps pairwise distances across staggered rows',()=>{
 const a={col:3,row:2},b={col:5,row:3},to={col:3,row:3};
 const aa=translatedCell(a,a,to,'hex'),bb=translatedCell(b,a,to,'hex');
 assert.deepEqual(aa,to);assert.equal(gridSteps(aa,bb,'hex'),gridSteps(a,b,'hex'));assert.equal(gridSteps(b,bb,'hex'),1);
});
test('a blocked member prevents the entire step',()=>{
 const members=[['a',{col:0,row:0}],['b',{col:1,row:0}]];
 const result=planGroupStep(members,members[0][1],{col:1,row:0},'square',id=>id==='b'?{blocked:'Sem deslocamento'}:{cost:1.5});
 assert.equal(result.blocked,'Sem deslocamento');assert.equal(result.plan.length,0);assert.equal(members[0][1].col,0);
});
test('individual movement costs are retained',()=>{
 const r=planGroupStep([['a',{col:1,row:1}],['b',{col:2,row:1}]],{col:1,row:1},{col:2,row:1},'square',id=>({cost:id==='a'?1.5:3}));assert.deepEqual(r.plan.map(x=>x.cost),[1.5,3]);
});
test('six meter radius on 1.5 meter grid equals four cells',()=>{
 const a={x:10,y:10},b=exactEndpoint(a,{x:10,y:11},'circle',6/1.5,0);
 assert.equal(geometry(a,b,'circle').attrs.r,4);
});
test('exact rectangle and cone dimensions preserve direction',()=>{
 const a={x:10,y:10},b=exactEndpoint(a,{x:5,y:8},'rect',4,2);
 assert.deepEqual(geometry(a,b,'rect').measure,[4,2]);const c=exactEndpoint(a,{x:9,y:10},'cone',6,0);assert.equal(geometry(a,c,'cone').measure[0],6);
});
test('old scenarios and malformed markings are safe',()=>{
 assert.deepEqual(sanitize(undefined),[]);assert.deepEqual(sanitize([{kind:'script'}]),[]);
 const z={kind:'circle',color:'#45b8df',a:{x:1,y:1},b:{x:-3,y:1}};
 assert.deepEqual(sanitize([z]),[z]);
});
