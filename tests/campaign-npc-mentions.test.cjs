const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const source=fs.readFileSync(require.resolve('../js/campanha.js'),'utf8');
const code=source.slice(source.indexOf('function validSessionRef('),source.indexOf('let npcMentionRanges='));
const {npcMentionIndex}=new Function(code+';return {npcMentionIndex};')();
const npcs=[{id:'v',nome:'Velária',tipo:'NPC'},{id:'w',nome:'Wilhelm',tipo:'NPC'},{id:'w2',nome:'Wilhelm II',tipo:'NPC'},{id:'g',nome:'Culto',tipo:'Grupo'}];
test('names repeat across chapters, case and accents without changing the narrative',()=>{const match=npcMentionIndex(npcs);assert.deepEqual(match('Velária e VELARIA.').map(m=>m.id),['v','v']);assert.deepEqual(match('Wilhelm voltou na sessão 10.').map(m=>m.id),['w']);assert.deepEqual(match('Culto e Veláriana'),[]);});
test('longest name wins and duplicated names require manual choice',()=>{const match=npcMentionIndex([...npcs,{id:'v2',nome:'Velária',tipo:'NPC'}]);assert.deepEqual(match('Velária, Wilhelm II e Wilhelm.').map(m=>m.id),['w2','w']);});
test('Unicode and regex punctuation preserve correct original offsets',()=>{const match=npcMentionIndex([{id:'a',nome:'A. Élfia',tipo:'NPC'}]);const str='😀 A. E\u0301lfia!';const hit=match(str)[0];assert.equal(str.slice(hit.start,hit.end),'A. E\u0301lfia');});
