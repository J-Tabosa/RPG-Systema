const test=require('node:test'),assert=require('node:assert/strict');
const {sheetReferences,npcReferences,ensureFree}=require('../js/rpg-integrity.js');
const {mergeJSON}=require('../js/rpg-storage.js');
test('all campaign and combat sheet references prevent deletion',()=>{
 const c={id:'c',nome:'Beliham',participantes:['m'],sessoes:[{titulo:'Capítulo 9',texto:"<span data-rpg-ref='sheet:m'>Monstro</span>",monstrosVinculados:['m']}],worldbook:{bestiario:['m'],npcs:[{id:'n',nome:'Sephiro',fichaId:'m'},{id:'g',nome:'Grupo',leaderType:'sheet',leaderId:'m'}],quests:[{nome:'Caça',monstrosVinculados:['m']}],eventos:[{nome:'Rumor',monstrosVinculados:['m']}]}};
 const refs=sheetReferences([c],'m',[['s:run',{combatants:[{fichaId:'m'}]}]]);assert.equal(refs.length,8);assert.throws(()=>ensureFree(refs),/Registro vinculado/);assert.deepEqual(sheetReferences([c],'free'),[]);ensureFree([]);
});
test('NPC links and group membership prevent deletion until unlinked',()=>{
 const c={sessoes:[{titulo:'Ato I',texto:'<span data-rpg-ref="npc:n">NPC</span>'}],worldbook:{npcs:[{id:'n',nome:'NPC'},{id:'g',nome:'Grupo',leaderType:'npc',leaderId:'n'},{id:'member',nome:'Membro',groupId:'g'}]}};
 assert.deepEqual(npcReferences(c,'n'),['Ato I','Grupo']);assert.deepEqual(npcReferences(c,'g'),['Membro']);assert.deepEqual(npcReferences(c,'member'),[]);
});
test('identical stale nested coin and resource deductions are conflicts rather than lost updates',()=>{
 const base=[{id:'p',moedas:{ouro:10,prata:2},habilidades:[{id:'h',usesSpent:0}],spellSlots:[{level:1,total:2,used:0}]}];
 for(const change of [x=>x[0].moedas.ouro--,x=>x[0].habilidades[0].usesSpent++,x=>x[0].spellSlots[0].used++]){const next=structuredClone(base);change(next);assert.throws(()=>mergeJSON(JSON.stringify(base),JSON.stringify(next),JSON.stringify(next),'fichas'),{name:'RPGConflict'});}
 const a=structuredClone(base),b=structuredClone(base);a[0].moedas.ouro--;b[0].habilidades[0].usesSpent++;const merged=JSON.parse(mergeJSON(JSON.stringify(base),JSON.stringify(a),JSON.stringify(b),'fichas'));assert.equal(merged[0].moedas.ouro,9);assert.equal(merged[0].habilidades[0].usesSpent,1);
});
test('identical compatible simple fields still merge',()=>{assert.equal(mergeJSON('[{"id":"p","tags":[]}]','[{"id":"p","tags":["novo"]}]','[{"id":"p","tags":["novo"]}]','fichas'),'[{"id":"p","tags":["novo"]}]');});
