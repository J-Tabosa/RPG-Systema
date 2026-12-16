const test=require('node:test'),assert=require('node:assert/strict');
const {buildIndex,search,norm}=require('../js/shell.js');
const {validateManifest,KEYS,empty,safeKey}=require('../js/global-backup.js');
test('global search indexes local data, campaign references, tools and catalogs',()=>{
 const rows=buildIndex([{id:'m',type:'monster',name:'Dragão Verde',race:'Dragão'},{id:'p',name:'Clérigo'}],[{id:'c',nome:'Sangue Negro',sessoes:[{id:'s',titulo:'Capítulo 09',subtitulo:'Beliham',cenarios:[{id:'v',nome:'Porto'}]}],worldbook:{npcs:[{id:'n',nome:'Sephiro',local:'Beliham'}],quests:[{id:'q',nome:'Caçada'}],eventos:[{id:'e',nome:'O Navio Fantasma'}]}}],[{id:'i',nome:'Anel de Proteção'}],[{id:'a',nome:'Míssil Mágico'}]);
 assert.equal(search(rows,'dragao verde')[0].params.id,'m');
 assert.deepEqual(search(rows,'sephiro')[0].params,{id:'c',npc:'n'});
 assert.deepEqual(search(rows,'beliham','Capítulo')[0].params,{id:'c',chapter:'s'});
 assert.equal(search(rows,'navio')[0].params.tab,'eventos');
 assert.equal(search(rows,'missil magico','Magia')[0].page,'magias');
 assert.equal(search(rows,'anel protecao','Item')[0].page,'itens');
 assert.equal(search(rows,'porto','Cenário')[0].params.scene,'v');
 assert.equal(search(rows,'dragao','Ficha').length,0);
 assert.equal(norm(' ÁÉÎ '),'aei');
});
test('search limits results and ranks exact names before contextual matches',()=>{
 const rows=buildIndex(Array.from({length:150},(_,i)=>({id:'m'+i,name:i?'Lobo '+i:'Lobo',type:'monster'})),[],[],[]);
 assert.equal(search(rows,'lobo').length,60);assert.equal(search(rows,'lobo')[0].title,'Lobo');
});
test('profile backup manifest rejects foreign formats, duplicate or unknown collection keys',()=>{
 const good={format:'RPG-Systema-profile',version:1,records:KEYS.map(key=>({key,file:'records/'+key+'.json'})),images:[],scenes:[],prefs:{rpg_theme:'dark'}};
 assert.equal(validateManifest(good),good);
 assert.throws(()=>validateManifest({...good,format:'other'}));
 assert.throws(()=>validateManifest({...good,records:[...good.records.slice(1),good.records[1]]}));
 assert.throws(()=>validateManifest({...good,images:[{key:'../evil',file:'x'}]}));
 assert.throws(()=>validateManifest({...good,prefs:{password:'secret'}}));
 assert.equal(empty([]),true);assert.equal(empty({racas:[],classes:[]}),true);assert.equal(empty([{id:'x'}]),false);assert.equal(safeKey('campaign-atlas:c'),true);
});