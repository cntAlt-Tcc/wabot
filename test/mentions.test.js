import test from 'node:test';
import assert from 'node:assert/strict';
import { mentionJid, mentionOf, findGroupParticipant } from '../src/utils/mentions.js';
import { resolveTarget } from '../src/utils/target.js';
import { resolveSender } from '../src/utils/jid.js';
import sorteio from '../src/commands/admin/sorteio.js';
import tagall from '../src/commands/admin/tagall.js';

const LID = '46734310932510@lid';
const PN = '5511999999999@s.whatsapp.net';

const grupo = {
  participants: [
    { id: LID, phoneNumber: PN, admin: null },
    { id: '111222333444555@lid', admin: null }
  ]
};

test('menção usa o telefone quando o participante só traz LID', () => {
  assert.equal(mentionJid({ id: LID, phoneNumber: PN }), PN);
  assert.equal(mentionJid({ id: PN }), PN);
});

test('sem telefone conhecido a menção cai no LID', () => {
  assert.equal(mentionJid({ id: LID }), LID);
  assert.equal(mentionJid(LID), LID);
  assert.equal(mentionJid(null), '');
});

test('mentionOf devolve texto @numero e o jid do telefone', () => {
  assert.deepEqual(mentionOf(grupo, LID), { jid: PN, number: '5511999999999', text: '@5511999999999' });
});

test('findGroupParticipant acha pelo LID e pelo telefone', () => {
  assert.equal(findGroupParticipant(grupo, LID)?.id, LID);
  assert.equal(findGroupParticipant(grupo, PN)?.id, LID);
  assert.equal(findGroupParticipant(grupo, '999@lid'), null);
});

test('alvo marcado como LID vira menção de telefone', () => {
  const target = resolveTarget({
    message: { message: { extendedTextMessage: { text: '.ban', contextInfo: { mentionedJid: [LID] } } } },
    groupMetadata: grupo
  });

  // o jid cru continua sendo o que vai nas chamadas de grupo
  assert.equal(target.jid, LID);
  assert.equal(target.mention, PN);
  assert.equal(target.mentionNumber, '5511999999999');
});

test('autor citado (sem menção) também é resolvido para o telefone', () => {
  const target = resolveTarget({
    message: { message: { extendedTextMessage: { text: '.ban', contextInfo: { participant: LID } } } },
    groupMetadata: grupo
  });

  assert.equal(target.mention, PN);
});

test('resolveSender expõe o telefone alternativo para menção', () => {
  const sender = resolveSender({
    key: { participant: LID, participantAlt: PN, remoteJid: '123@g.us' }
  });

  assert.equal(sender.jid, LID);
  assert.equal(sender.mention, PN);
  assert.equal(sender.mentionNumber, '5511999999999');
});

test('sorteio marca o vencedor pelo telefone, não pelo LID', async () => {
  const replies = [];
  await sorteio.handle({
    reply: async (text, options) => { replies.push({ text, options }); },
    fullArgs: 'rola',
    groupMetadata: { participants: [{ id: LID, phoneNumber: PN, admin: null }] },
    socket: { user: { id: '5511888888888@s.whatsapp.net' } }
  });

  assert.equal(replies.length, 1);
  const [{ text, options }] = replies;
  assert.match(text, /Vencedor: @5511999999999/);
  assert.doesNotMatch(text, /@46734310932510/);
  assert.deepEqual(options.mentions, [PN]);
});

test('tagall marca todo mundo pelo telefone quando existe', async () => {
  const replies = [];
  await tagall.handle({
    reply: async (text, options) => { replies.push({ text, options }); },
    groupMetadata: grupo,
    fullArgs: 'oi'
  });

  const [{ text, options }] = replies;
  assert.match(text, /@5511999999999/);
  assert.match(text, /@111222333444555/);
  assert.deepEqual(options.mentions, [PN, '111222333444555@lid']);
});
