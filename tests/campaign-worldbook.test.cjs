const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize,collectBestiary,atlasKey,monsterFolders}=require('../js/campaign-worldbook.js');
const security=require('../js/security.js');
test('legacy campaigns keep their sessions and receive empty worldbook sections without mutation',()=>{
 const c={id:'camp_1',descricao:'Original',sessoes:[{id:'cap_1',cenarios:[{id:'scene_1'}]}]};
 const before=JSON.stringify(c);
 assert.deepEqual(normalize(c),{quests:[],eventos:[],atlas:[],diario:[],npcs:[],bestiario:[]});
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

test('monster picker preserves Monstropedia folder names, order, and empty folders',()=>{
 const folders=[{id:'custom',nome:'Sangue Negro'},{id:'base',nome:'Base'},{id:'manual',nome:'Manual dos Monstros'}];
 const fichas=[{id:'m1',type:'monster',name:'Dragão',folder:'custom'},{id:'m2',type:'monster',name:'Goblin'},{id:'npc',type:'npc',folder:'custom'},{id:'m3',type:'monster',folder:'old'},{id:'m1',type:'monster',folder:'base'}];
 const groups=monsterFolders(fichas,folders);
 assert.deepEqual(groups.map(g=>[g.id,g.nome,g.total]),[['custom','Sangue Negro',1],['base','Base',1],['manual','Manual dos Monstros',0],['old','old',1]]);
 assert.deepEqual(groups.flatMap(g=>g.monsters.map(f=>f.id)),['m1','m2','m3']);
});
test('monster search is accent-insensitive and finds names across all folders',()=>{
 const folders=[{id:'base',nome:'Base'},{id:'book',nome:'Livro'}];
 const fichas=[{id:'1',type:'monster',name:'Dragão Verde'},{id:'2',type:'monster',name:'Dragão Azul',folder:'book'},{id:'3',type:'monster',name:'Goblin',folder:'book'}];
 const groups=monsterFolders(fichas,folders,'dragao');
 assert.deepEqual(groups.map(g=>[g.id,g.total,g.monsters.length]),[['base',1,1],['book',2,1]]);
 assert.equal(monsterFolders(fichas,folders,'inexistente').length,0);
});
test('folder grouping does not impose a global 150-creature limit',()=>{
 const fichas=Array.from({length:350},(_,i)=>({id:'m'+i,type:'monster',name:'Criatura '+i,folder:'book'}));
 assert.equal(monsterFolders(fichas,[{id:'book',nome:'Livro'}])[0].monsters.length,350);
});

test('quest and event threats are collected without duplicating sheets',()=>{
 const c={worldbook:{quests:[{id:'q1',nome:'Quest',monstrosVinculados:['m1']}],eventos:[{id:'e1',nome:'Evento',monstrosVinculados:['m1','m2']}]}};
 assert.equal(normalize(c).eventos.length,1);
 assert.deepEqual(collectBestiary(c,[{id:'m1',type:'monster'},{id:'m2',type:'monster'}]).map(f=>f.id),['m1','m2']);
});
