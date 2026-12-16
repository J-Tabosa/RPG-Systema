const test=require('node:test'),assert=require('node:assert/strict');const {plan}=require('../js/campaign-partial.js');
const sheet=(id,name,type='monster')=>({id,name,type,attrs:[],combat:[],habilidades:[],equipment:[],skills:[]});
const c={id:'c',nome:'Sangue',sessoes:[{id:'ch1',titulo:'Capítulo 01',texto:'<p>Original</p>',cenarios:[{id:'scene',nome:'Mapa'}],monstrosVinculados:['m1']}],worldbook:{npcs:[{id:'npc1',nome:'Sephiro',fichaId:'seph',loja:{ativa:true,itens:[{nome:'Anel',quantidade:'2'}]}}],quests:[{id:'q1',nome:'Quest antiga',status:'Concluída'}],eventos:[],bestiario:['m1']}};
const sheets=[{...sheet('m1','Dragão'),hp:60},{...sheet('seph','Sephiro','neutral'),moedas:{ouro:300}}],folders=[{id:'base',nome:'Base'}];
const pack={format:'RPG-Systema-chapter',version:1,sessoes:[{id:'ch2',titulo:'Capítulo 02',texto:'<h2>Ato I</h2><p><span data-rpg-ref="npc:sephiro">Sephiro</span> e <span data-rpg-ref="sheet:dragon">Dragão</span></p>',monstrosVinculados:['dragon','new']}],npcs:[{id:'sephiro',nome:'Sephiro',tipo:'NPC',fichaId:'seph_alias',loja:{ativa:false}},{id:'new_npc',nome:'Alaric',local:'Beliham'}],fichas:[sheet('dragon','Dragão'),sheet('seph_alias','Artífice','neutral'),sheet('new','Aboleth')],quests:[{id:'q2',nome:'Nova caça',monstrosVinculados:['new']}],eventos:[{id:'ev1',nome:'Rumor',monstrosVinculados:['dragon']}]};
test('partial chapter remaps existing IDs, preserves records, imports threats and optional content',()=>{
 const r=plan(c,sheets,folders,pack);assert.deepEqual(r.campaign.sessoes[0],c.sessoes[0]);assert.equal(r.campaign.sessoes.length,2);
 assert.deepEqual(r.campaign.sessoes[1].monstrosVinculados,['m1','new']);assert.match(r.campaign.sessoes[1].texto,/npc:npc1/);assert.match(r.campaign.sessoes[1].texto,/sheet:m1/);
 assert.deepEqual(r.campaign.worldbook.npcs[0],c.worldbook.npcs[0]);assert.equal(r.campaign.worldbook.npcs[1].local,'Beliham');assert.deepEqual(r.sheets.slice(0,2),sheets);
 assert.equal(r.sheets.length,3);assert.deepEqual(r.campaign.worldbook.quests[1].monstrosVinculados,['new']);assert.deepEqual(r.campaign.worldbook.eventos[0].monstrosVinculados,['m1']);assert.equal(c.sessoes.length,1);assert.equal(r.counts.reusedSheets,2);
});
test('append and replacement preserve chapter identity, existing links and maps',()=>{
 const section={format:pack.format,version:1,texto:'<h3>Ato II</h3><p>Continuação</p>',monstrosVinculados:['m1']};
 const a=plan(c,sheets,folders,section,{mode:'append',targetId:'ch1'});assert.equal(a.campaign.sessoes[0].texto,c.sessoes[0].texto+section.texto);
 const b=plan(c,sheets,folders,section,{mode:'replace',targetId:'ch1'});assert.equal(b.campaign.sessoes[0].texto,section.texto);
 for(const x of [a,b]){assert.equal(x.campaign.sessoes[0].id,'ch1');assert.deepEqual(x.campaign.sessoes[0].cenarios,c.sessoes[0].cenarios);}
});
test('unknown threats and duplicate chapters are rejected without changing original data',()=>{
 const bad={...pack,sessoes:[{...pack.sessoes[0],monstrosVinculados:['absent']}]};assert.throws(()=>plan(c,sheets,folders,bad),/não encontrada/);
 assert.throws(()=>plan(c,sheets,folders,{...pack,sessoes:[{...pack.sessoes[0],titulo:'Capítulo 01'}]}),/Já existe/);assert.equal(c.sessoes.length,1);
});
test('record-only imports keep existing quest status and do not duplicate known NPCs',()=>{
 const r=plan(c,sheets,folders,{format:pack.format,version:1,npcs:[{id:'different',nome:'SEPHIRO',tipo:'NPC'}],quests:[{id:'other',nome:'Quest antiga',status:'Disponível',monstrosVinculados:['m1']}]},{mode:'records'});
 assert.equal(r.campaign.worldbook.npcs.length,1);assert.equal(r.campaign.worldbook.quests[0].status,'Concluída');assert.deepEqual(r.campaign.sessoes,c.sessoes);
});
test('ambiguous names require explicit IDs and sanitizer is called',()=>{
 assert.throws(()=>plan(c,[...sheets,sheet('m2','Dragão')],folders,pack),/mais de um/);
 let called=false;const r=plan(c,sheets,folders,pack,{sanitize:v=>{called=true;return v.replace('Ato I','Ato I limpo');}});assert.ok(called);assert.match(r.campaign.sessoes[1].texto,/limpo/);
});