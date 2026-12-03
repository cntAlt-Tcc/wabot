import test from 'node:test';
import assert from 'node:assert/strict';
import { jidNumber, isGroupJid, isLidJid, resolveSender, normalizeJid } from '../src/utils/jid.js';

test('jidNumber extrai apenas dígitos', () => {
  assert.equal(jidNumber('5511999999999:12@s.whatsapp.net'), '5511999999999');
  assert.equal(jidNumber(''), '');
});

test('normalizeJid remove o sufixo de dispositivo', () => {
  assert.equal(normalizeJid('5511999999999:12@s.whatsapp.net'), '5511999999999@s.whatsapp.net');
});

test('identifica grupo e LID', () => {
  assert.equal(isGroupJid('120363000000000000@g.us'), true);
  assert.equal(isGroupJid('5511999999999@s.whatsapp.net'), false);
  assert.equal(isLidJid('123456789@lid'), true);
});

test('resolveSender usa o telefone quando o participante é PN', () => {
  const sender = resolveSender({ key: { remoteJid: '5511999999999@s.whatsapp.net' } });
  assert.deepEqual(sender.phones, ['5511999999999']);
  assert.deepEqual(sender.lids, []);
});

test('resolveSender guarda LID e telefone alternativo', () => {
  const sender = resolveSender({
    key: {
      remoteJid: '120363000000000000@g.us',
      participant: '999999999999@lid',
      participantAlt: '5511988888888@s.whatsapp.net'
    }
  });
  assert.deepEqual(sender.lids, ['999999999999']);
  assert.deepEqual(sender.phones, ['5511988888888']);
});
