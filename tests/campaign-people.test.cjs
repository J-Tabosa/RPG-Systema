const test=require('node:test');
const assert=require('node:assert/strict');
const {records,isGroup,sheetIds,assignMembers,removeRecord,photoKey}=require('../js/campaign-people.js');
const g={id:'g',nome:'Culto Maria',tipo:'Organização'};
const npc={id:'n',nome:'Maria',tipo:'NPC',grupo:'Culto Maria',fichaId:'f'};
test('legacy affiliation resolves a unique matching organization without modifying original data',()=>{
 const c={worldbook:{npcs:[g,npc]}};const before=JSON.stringify(c);
 assert.equal(records(c)[1].groupId,'g');assert.equal(JSON.stringify(c),before);
});
test('unmatched and explicitly manual affiliations survive',()=>{
 const c={worldbook:{npcs:[g,{...npc,grupo:'Outro culto'},{...npc,id:'n2',groupId:'',grupo:'Culto Maria'}]}};
 assert.equal(records(c)[1].grupo,'Outro culto');assert.equal(records(c)[2].groupId,'');assert.equal(records(c)[2].grupo,'Culto Maria');
});
test('duplicate group names are not linked arbitrarily',()=>{
 const c={worldbook:{npcs:[g,{...g,id:'g2'},npc]}};assert.equal(records(c)[2].groupId,'');assert.equal(records(c)[2].grupo,'Culto Maria');
});
test('membership can transfer and remove NPCs without deleting them or their sheet references',()=>{
 const list=[g,{...g,id:'g2'},{...npc,groupId:'g2'},{...npc,id:'n2',groupId:'g'}];
 const next=assignMembers(list,'g',['n']);assert.equal(next[2].groupId,'g');assert.equal(next[2].fichaId,'f');assert.equal(next[3].groupId,'');assert.equal(list[2].groupId,'g2');
});
test('deleting organization preserves its members and deleting NPC clears leadership',()=>{
 const list=[{...g,leaderType:'npc',leaderId:'n'},{...npc,groupId:'g'}];
 assert.equal(removeRecord(list,'g')[0].groupId,'');assert.equal(removeRecord(list,'g')[0].fichaId,'f');
 assert.equal(removeRecord(list,'n')[0].leaderId,'');
});
test('campaign sheet filter includes participants, session creatures, NPC sheets and sheet leaders',()=>{
 const c={participantes:['p'],sessoes:[{monstrosVinculados:['m']}],worldbook:{npcs:[{...g,leaderType:'sheet',leaderId:'l'},npc]}};
 assert.deepEqual([...sheetIds(c)].sort(),['f','l','m','p']);
});
test('photo keys are separate from atlas and across campaigns',()=>{
 assert.notEqual(photoKey('c','n'),photoKey('d','n'));assert.notEqual(photoKey('c','n'),photoKey('c','g'));assert.equal(photoKey('c','n'),'campaign-atlas:c:people:n');
});
