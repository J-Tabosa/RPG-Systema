const test=require('node:test');
const assert=require('node:assert/strict');
const {savedRoster,mergeRoster,inPhase,dropPhase,startAtFirst,phasePositions}=require('../js/tracker-advanced.js');

const hero={id:'p',type:'player',phaseOwner:'all',hpCur:6,conditions:['Caído']};
const local={id:'m',type:'monster',phaseOwner:0};
const ally={id:'n',type:'neutral',phaseOwner:1};
const select=(list,index)=>list.filter(c=>inPhase(c,index));
const at=(id,col)=>[id,{col,row:0}];

test('existing multi-phase scenes retain shared combatants and single maps start local',()=>{
 const old={combatants:[{id:'m',type:'monster'},{id:'p',type:'player'}]};
 assert.deepEqual(select(savedRoster(old),1),[]);
 const migrated=savedRoster({...old,phases:[{},{}]});
 assert.equal(select(migrated,0).length,2);
 assert.equal(select(migrated,1).length,2);
 assert.equal(old.combatants[0].phaseOwner,undefined);
});
test('new combatants stay local, pinned records share state, removed records stay gone',()=>{
 const active=[hero,{id:'boss',type:'monster',phaseOwner:'all'},{id:'minion',type:'monster'}];
 const next=mergeRoster([local,hero,ally],active,0);
 assert.deepEqual(select(next,0).map(c=>c.id),['p','boss','minion']);
 assert.deepEqual(select(next,1).map(c=>c.id),['p','boss','n']);
 assert.strictEqual(select(next,1)[0],hero);
 const removed=mergeRoster(next,[ally],1);
 assert.deepEqual(select(removed,0).map(c=>c.id),['minion']);
 assert.deepEqual(select(removed,1),[ally]);
});
test('saving preparation from phase two retains reserves and selects a valid opening focus',()=>{
 const state={combatants:[ally,hero,local],currentTurn:0,phaseIndex:1,
   positions:[at('n',7),at('p',5)],phases:[{name:'Início',layout:{positions:[at('m',1),at('p',2)]}},{name:'Final'}]};
 const first=startAtFirst(state);
 assert.equal(first.phaseIndex,0);
 assert.equal(first.combatants[first.currentTurn].id,'p');
 assert.deepEqual(first.positions,[at('p',2),at('m',1)]);
 assert.deepEqual(first.phases[1].layout.positions,state.positions);
 assert.equal(first.combatants.length,3);
 assert.deepEqual(phasePositions(select(first.combatants,1),first.positions,state.positions,true),[at('n',7),at('p',2)]);
 assert.equal(state.phaseIndex,1);
});
test('removing a phase drops only its locals, reindexes later locals and preserves pins',()=>{
 const roster=[local,hero,ally,{id:'other',phaseOwner:2}];
 const result=dropPhase(roster,0);
 assert.deepEqual(select(result,0).map(c=>c.id),['p','n']);
 assert.deepEqual(select(result,1).map(c=>c.id),['p','other']);
 assert.equal(ally.phaseOwner,1);
 assert.deepEqual(dropPhase(roster,1).map(c=>c.id),['m','p','other']);
});
