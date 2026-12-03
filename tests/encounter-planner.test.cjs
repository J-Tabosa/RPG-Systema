const {test} = require('node:test');
const assert = require('node:assert/strict');
const {parseCr, crOf, monsterXp, parseParty, estimate} = require('../js/tracker-advanced-encounter.js');

test('reconhece ND do bestiário e ficha, sem confundir desconhecido com ND 0', () => {
  assert.equal(parseCr('Nível de Desafio: ½ (100 XP)'), '1/2');
  assert.equal(parseCr('CR 1/8 (25 XP)'), '1/8');
  assert.equal(parseCr('0,25'), '1/4');
  assert.equal(crOf({level:'4',statblock:{challenge:'5 (1,800 XP)'}}), '5');
  assert.equal(parseCr('Não informado'), null);
  assert.equal(monsterXp('0', {statblock:{challenge:'0 (0 XP)'}}), 0);
});

test('3 criaturas ND 4 são mortais contra quatro jogadores de nível 4', () => {
  const r = estimate([{qty:3,xp:1100}], parseParty('4, 4, 4, 4'));
  assert.deepEqual(r, {base:3300, adjusted:6600, multiplier:2, unknown:0, total:3, rating:'Mortal', budget:[500,1000,1500,2000], recommendedLevel:10});
});

test('adapta multiplicador por grupo pequeno/grande; criaturas ignoradas ainda contam no XP', () => {
  assert.equal(estimate([{qty:3,xp:1100}], [4,4]).adjusted, 8250);
  assert.equal(estimate([{qty:3,xp:1100}], [4,4,4,4,4,4]).adjusted, 4950);
  const r=estimate([{qty:1,xp:1100}, {qty:3,xp:25,ignore:true}], [4,4,4]);
  assert.equal(r.base,1175);
  assert.equal(r.adjusted,1175);
});

test('limiares somam níveis mistos e ND faltante não inventa resultado', () => {
  assert.deepEqual(estimate([{qty:1,xp:100}], [2,4]).budget, [175,350,525,700]);
  assert.equal(estimate([{qty:3,xp:null}], [4,4,4]).rating,null);
  assert.equal(parseParty('4, 0, 4'),null);
  assert.equal(parseParty('4, 25'),null);
  assert.deepEqual(parseParty('4 5; 6'),[4,5,6]);
});


test('ND do combate é o nível recomendado para o tamanho de grupo informado', () => {
  const r = (qty, xp, levels) => estimate([{qty,xp}],levels);
  assert.equal(r(1,1100,[4,4,4,4]).recommendedLevel, 4);
  assert.equal(r(3,1100,[4,4,4,4]).recommendedLevel, 10);
  assert.equal(r(3,1100,[5,5,5,5]).recommendedLevel, 10);
  assert.equal(r(3,1100,[4,4,4,4,4]).recommendedLevel, 8);
  assert.equal(r(3,1100,[4,4,4]).recommendedLevel, 11);
  assert.equal(r(3,1100,[4,4]).recommendedLevel, 15);
  assert.equal(r(3,1100,[10,10,10,10]).rating, 'Médio');
  assert.equal(r(3,1100,[4,4,4,4]).rating, 'Mortal');
  assert.equal(r(3,1100,[]).recommendedLevel, null);
  assert.equal(r(3,null,[4,4,4,4]).recommendedLevel, null);
  assert.equal(r(1,0,[4,4,4,4]).recommendedLevel, 1);
  assert.equal(r(50,155000,[1]).recommendedLevel, '>20');
});
