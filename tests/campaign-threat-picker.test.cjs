const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../js/campanha.js'),'utf8');
const helpers=source.slice(source.indexOf('function threatFolders('),source.indexOf('function showMonstrosFoldersCamp()'));
const {threatFolders}=new Function(helpers+';return {threatFolders};')();
const fichas=[{id:'a',type:'monster',name:'Dragão Verde',folder:'manual'},{id:'b',type:'monster',name:'Dragão Azul',folder:'custom'},{id:'c',type:'monster',name:'Goblin'},{id:'d',type:'npc',name:'Dragão'},{id:'e',type:'monster',name:'Lobo',nameOriginal:'Wolf',pasta:'legacy'},{id:'a',type:'monster',name:'Duplicado',folder:'custom'}];
const folders=[{id:'manual',nome:'Manual dos Monstros'},{id:'custom',nome:'Sangue'}];
test('threat picker uses real folder labels, legacy folders and deduplicates',()=>{assert.deepEqual(threatFolders(fichas,folders).map(g=>[g.id,g.nome,g.monstros.length]),[['manual','Manual dos Monstros',1],['custom','Sangue',1],['base','Base',1],['legacy','legacy',1]]);});
test('global search matches monster names ignoring accents and case',()=>{assert.deepEqual(threatFolders(fichas,folders,'DRAGAO').flatMap(g=>g.monstros.map(m=>m.id)),['a','b']);assert.equal(threatFolders(fichas,folders,'wolf')[0].monstros[0].id,'e');assert.equal(threatFolders(fichas,folders,'zzz').length,0);});
test('large folders remain searchable without truncation',()=>{const all=Array.from({length:500},(_,i)=>({id:'m'+i,type:'monster',name:'Criatura '+i,folder:'manual'}));assert.equal(threatFolders(all,folders)[0].monstros.length,500);assert.equal(threatFolders(all,folders,'Criatura 499')[0].monstros[0].id,'m499');});
