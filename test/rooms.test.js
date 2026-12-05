import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM_MODES, modeName, parseSalaArgs, stateLabel } from '../src/rooms.js';
import { normalizePlayers } from '../src/rooms-monitor.js';

test('aceita modo 1..14 com senha numérica', () => {
  assert.deepEqual(parseSalaArgs(['1', '1234']), { ok: true, mode: 1, password: '1234' });
  assert.deepEqual(parseSalaArgs(['14', '9']), { ok: true, mode: 14, password: '9' });
});

test('recusa modo fora da faixa, senha não numérica e argumentos faltando', () => {
  assert.equal(parseSalaArgs([]).reason, 'missing');
  assert.equal(parseSalaArgs(['0', '1234']).reason, 'mode');
  assert.equal(parseSalaArgs(['15', '1234']).reason, 'mode');
  assert.equal(parseSalaArgs(['abc', '1234']).reason, 'mode');
  assert.equal(parseSalaArgs(['1', '12a4']).reason, 'password');
  assert.equal(parseSalaArgs(['1', '']).reason, 'missing');
  assert.equal(parseSalaArgs(['1', '12345678901234567']).reason, 'password');
});

test('lista os 14 modos na ordem do menu', () => {
  assert.equal(ROOM_MODES.length, 14);
  assert.equal(modeName(1), 'Apostado Sem Carregamento');
  assert.equal(modeName(14), 'Apostado Gelado Infinito M3'.replace('Gelado', 'Gelo'));
  assert.equal(modeName(99), 'Modo 99');
});

test('traduz os estados da sala', () => {
  assert.equal(stateLabel('waiting'), 'Aguardando jogadores');
  assert.equal(stateLabel('started'), 'Em andamento');
  assert.equal(stateLabel('closed'), 'Encerrada');
});

test('normaliza jogadores vindos em formatos diferentes', () => {
  const fromArray = normalizePlayers([{ uid: '1', nickname: 'A' }, { player_uid: '2', nick: 'B' }]);
  assert.deepEqual(fromArray.map(player => player.uid), ['1', '2']);

  const fromEnvelope = normalizePlayers({ players: [{ uid: 3 }] });
  assert.deepEqual(fromEnvelope.map(player => player.uid), ['3']);

  assert.deepEqual(normalizePlayers({ players: [{ nickname: 'sem uid' }] }), []);
});
