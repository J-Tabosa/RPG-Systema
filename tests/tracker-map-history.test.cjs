const test=require('node:test'),assert=require('node:assert/strict');
const {createHistory}=require('../js/tracker-advanced.js');
test('one gesture restores the initial position, fog and movement budget, and redo restores its final state',()=>{
 const h=createHistory(),before={positions:[['hero',{col:1,row:1}]],fog:['2,2'],spent:[]},after={positions:[['hero',{col:4,row:1}]],fog:[],spent:[['1:hero',4.5]]};
 assert.equal(h.record(before,after),true);assert.deepEqual(h.step(),before);assert.equal(h.canRedo,true);assert.deepEqual(h.step(true),after);assert.equal(h.canRedo,false);
});
test('new wall action invalidates redo and no-op actions are not recorded',()=>{
 const h=createHistory(),a={walls:[]},b={walls:['wall']},c={walls:['door']};
 assert.equal(h.record(a,a),false);assert.equal(h.canUndo,false);h.record(a,b);h.step();h.record(a,c);assert.equal(h.canRedo,false);assert.deepEqual(h.step(),a);assert.deepEqual(h.step(true),c);
});
test('history is bounded and clears when switching scenario or round',()=>{
 const h=createHistory(2);h.record(0,1);h.record(1,2);h.record(2,3);assert.equal(h.step(),2);assert.equal(h.step(),1);assert.equal(h.step(),null);h.clear();assert.equal(h.canRedo,false);
});
