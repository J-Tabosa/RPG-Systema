const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize,collectBestiary,atlasKey}=require('../js/campaign-worldbook.js');
const security=require('../js/security.js');
test('legacy campaigns keep their sessions and receive empty worldbook sections without mutation',()=>{
 const c={id:'camp_1',descricao:'Original',sessoes:[{id:'cap_1',cenarios:[{id:'scene_1'}]}]};
 const before=JSON.stringify(c);
 assert.deepEqual(normalize(c),{quests:[],atlas:[],diario:[],npcs:[],bestiario:[]});
 assert.equal(JSON.stringify(c),before);
});
test('campaign worldbooks are independent and preserve records',()=>{
 const a={worldbook:{quests:[{id:'q1',nome:'Missão'}],bestiario:['m1','m1']}},b={};
 assert.equal(normalize(a).quests.length,1);assert.equal(normalize(b).quests.length,0);
 assert.deepEqual(normalize(a).bestiario,['m1']);
});
test('bestiary deduplicates manual links and chapter threats without altering sheets',()=>{
 const c={worldbook:{bestiario:['m1']},sessoes:[{monstrosVinculados:['m1','m2','npc']},{monstrosVinculados:['m2']}]};
 const fichas=[{id:'m1',type:'monster'},{id:'m2',type:'monster'},{id:'npc',type:'npc'},{id:'m3',type:'monster'}];
 assert.deepEqual(collectBestiary(c,fichas).map(f=>f.id),['m1','m2']);
 assert.deepEqual(c.worldbook.bestiario,['m1']);
});
test('atlas images use campaign-specific storage and validated export fields',()=>{
 assert.notEqual(atlasKey('camp_1'),atlasKey('camp_2'));
 const image='data:image/png;base64,AAAA';
 assert.equal(security.parse(JSON.stringify({atlasImageBase64:image})).atlasImageBase64,image);
 assert.throws(()=>security.parse(JSON.stringify({atlasImageBase64:'data:image/svg+xml;base64,AAAA'})));
});
