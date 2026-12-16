const assert = require('node:assert/strict');
const test = require('node:test');
const room = require('../js/tracker-map-room-core.js');

test('mesmo código formatado ou colado resolve a mesma sala', async () => {
  const code = 'ABCD-EFGH-JKLM';
  assert.equal(await room.peerId(code), await room.peerId('abcd efgh jklm'));
  assert.notEqual(await room.peerId(code), await room.peerId('ABCD-EFGH-JKLN'));
  await assert.rejects(room.peerId('9999-9999-9990'), /inválido/);
});

test('não oferece o TURN público desativado por padrão', () => {
  const net = room.iceOptions([]);
  assert.equal(net.hasRelay, false);
  assert.equal(net.peerOptions.config.iceServers.length, 1);
  const urls = [net.peerOptions.config.iceServers[0].urls].flat();
  assert.ok(urls.length > 0);
  for (const url of urls) assert.match(url, /^stun:/);
});

test('só oferece TURN com credenciais e URLs de ICE válidas', () => {
  const net = room.iceOptions([
    {urls:['turns:turn.example.org:443?transport=tcp','https://bad.example'],username:'teste',credential:'sessao'},
    {urls:'turn:turn.example.com:3478'},
    {urls:'stun:stun.example.com:3478'}
  ]);
  assert.equal(net.hasRelay,true);
  assert.deepEqual(net.peerOptions.config.iceServers.slice(1),[
    {urls:['turns:turn.example.org:443?transport=tcp'],username:'teste',credential:'sessao'},
    {urls:['stun:stun.example.com:3478']}
  ]);
  assert.match(room.routeError(net), /nem pelo retransmissor/);
  assert.match(room.routeError({hasRelay:false,relayUnavailable:true}), /indisponível/);
});

test('o canal JSON monta um quadro em ordem sem partir caracteres Unicode', async () => {
  const text = 'x'.repeat(3999) + '🎲' + 'z'.repeat(5000);
  let result;
  const receive = room.assembler((kind,id,value) => { result = {kind,id,value}; });
  await room.sendParts({open:true,send(part) {
    assert.doesNotMatch(part.s, /[\uD800-\uDBFF]$/);
    receive(JSON.parse(JSON.stringify(part)));
  }}, 'frame', 'f1', text);
  assert.deepEqual(result,{kind:'frame',id:'f1',value:text});
});
