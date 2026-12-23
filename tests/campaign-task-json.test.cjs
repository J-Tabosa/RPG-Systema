const test=require('node:test');
const assert=require('node:assert/strict');
const {pack,parse,plan}=require('../js/campaign-task-json.js');
const world={
 quests:[
  {id:'main',nome:'A praça',tipo:'Principal',status:'Em andamento',notas:'Fale com Ana.',npcId:'ana',privado:'segredo',
   vinculosTexto:[{campo:'notas',inicio:9,fim:12,texto:'Ana',ref:'npc:ana'}]},
  {id:'side',nome:'A festa',tipo:'Secundária',parentId:'main',dependencias:[{tipo:'quests',id:'child',modo:'concluida'}]},
  {id:'child',nome:'Pista',tipo:'Subquest',parentId:'side',monstrosVinculados:['lobo']},
  {id:'other',nome:'Outra',tipo:'Principal',notas:'segredo'}
 ],
 eventos:[
  {id:'song',nome:'A canção',notas:'Música',prazoHora:100,gatilho:'À noite',dependencias:[{tipo:'quests',id:'main',modo:'naoConcluida'}]},
  {id:'unrelated',nome:'Outro',notas:'segredo'}
 ],
 npcs:[{id:'ana',nome:'Ana',notas:'segredo'}],diario:[{nome:'segredo'}]
};
const sheets=[{id:'lobo',type:'monster'}];
const read=(kind,id)=>parse(JSON.stringify(pack(world,kind,id)),kind);
test('export scopes by descendant and event ID, excluding other records and private fields',()=>{
 const main=read('quests','main');
 assert.deepEqual(main.map(x=>x.id),['main','side','child']);
 assert.deepEqual(read('quests','side').map(x=>x.id),['side','child']);
 assert.deepEqual(read('quests','child').map(x=>x.id),['child']);
 assert.deepEqual(read('eventos','song'),[world.eventos[0]]);
 for(const data of [main,read('eventos','song')])assert.doesNotMatch(JSON.stringify(data),/segredo/);
});
test('revisions preserve progress, omitted children, original IDs and unedited campaign data',()=>{
 const input=read('quests','main').slice(0,1);
 input[0].notas='Vá até a praça. Fale com Ana.';input[0].status='Disponível';
 const {worldbook:w,warnings}=plan(world,'quests',input,sheets);
 assert.deepEqual(warnings,[]);
 assert.equal(w.quests[0].status,'Em andamento');
 assert.equal(w.quests[0].privado,'segredo');
 assert.equal(w.quests[0].vinculosTexto[0].inicio,input[0].notas.indexOf('Ana'));
 assert.deepEqual(w.quests.slice(1),world.quests.slice(1));
 assert.equal(w.eventos,world.eventos);assert.equal(w.diario,world.diario);
 assert.equal(world.quests[0].notas,'Fale com Ana.');
});
test('copies remap parent IDs and internal dependencies including forward references',()=>{
 const input=read('quests','main');
 const ids=new Map(input.map(x=>[x.id,'new_'+x.id]));
 const {worldbook:w,warnings}=plan(world,'quests',input,sheets,{ids});
 assert.deepEqual(warnings,[]);
 assert.deepEqual(w.quests.slice(0,4),world.quests);
 assert.equal(w.quests[5].parentId,'new_main');
 assert.equal(w.quests[5].dependencias[0].id,'new_child');
 assert.equal(w.quests[6].parentId,'new_side');
 assert.equal(w.quests[4].npcId,'ana');
 assert.deepEqual(w.quests[6].monstrosVinculados,['lobo']);
});
test('orphan subquests require a valid destination and missing links are reported',()=>{
 const child=read('quests','child');
 assert.throws(()=>plan({},'quests',child,[]),/superior/);
 const p=plan({quests:[world.quests[3]]},'quests',child,[],{parentId:'other'});
 assert.equal(p.incoming[0].parentId,'other');
 assert.match(p.warnings[0],/lobo/);
 const main=plan({},'quests',read('quests','main'),[]);
 assert.equal(main.incoming[0].notas,'Fale com Ana.');
 assert.deepEqual(main.incoming[0].vinculosTexto,[]);
 assert.equal(main.incoming[0].npcId,'');
 const event=plan({},'eventos',read('eventos','song'),[]);
 assert.match(event.warnings[0],/Dependência/);
 assert.deepEqual(event.incoming[0].dependencias,[]);
});
test('new completed event creates a journal entry only once',()=>{
 const input=read('eventos','song');input[0].status='Concluída';
 const {worldbook:w}=plan({quests:world.quests},'eventos',input,[]);
 assert.equal(w.diario.length,1);
 assert.equal(plan(w,'eventos',input,[]).worldbook.diario.length,1);
});
test('rejects cycles, collisions outside the branch and unexpected contents without mutating the campaign',()=>{
 const before=JSON.stringify(world);
 const input=read('quests','main');
 input[2].dependencias=[{tipo:'quests',id:'side',modo:'concluida'}];
 assert.throws(()=>plan(world,'quests',input,sheets),/circulares/);
 input[2].id='other';
 assert.throws(()=>plan(world,'quests',input,sheets),/outra missão/);
 const data=pack(world,'quests','main');
 assert.throws(()=>parse(JSON.stringify(data),'eventos'));
 for(const bad of [{id:'other',nome:'Outra',tipo:'Principal'},{...data.quests[1]},{...data.quests[2],id:'mal',nome:'<script>'}]){
   assert.throws(()=>parse(JSON.stringify({...data,quests:[...data.quests,bad]}),'quests'));
 }
 assert.throws(()=>parse('{"__proto__":{}}','quests'));
 assert.equal(JSON.stringify(world),before);
});
