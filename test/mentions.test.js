import test from 'node:test';
import assert from 'node:assert/strict';
import { mentionJid, mentionOf, mentionJidsFor, findGroupParticipant, isLidGroup } from '../src/utils/mentions.js';
import { resolveTarget } from '../src/utils/target.js';
import { resolveSender } from '../src/utils/jid.js';
import sorteio from '../src/commands/admin/sorteio.js';
import tagall from '../src/commands/admin/tagall.js';
import mute from '../src/commands/admin/mute.js';

const LID = '46734310932510@lid';
const PN = '5511999999999@s.whatsapp.net';

// grupo endereçado por telefone (o comum)
const grupo = {
  addressingMode: 'pn',
  participants: [
    { id: LID, phoneNumber: PN, admin: null },
    { id: '111222333444555@lid', admin: null }
  ]
};

// grupo endereçado por LID: só o LID destaca
const grupoLid = { ...grupo, addressingMode: 'lid' };

test('menção usa o telefone quando o participante só traz LID', () => {
  assert.equal(mentionJid({ id: LID, phoneNumber: PN }), PN);
  assert.equal(mentionJid({ id: PN }), PN);
});

test('sem telefone conhecido a menção cai no LID', () => {
  assert.equal(mentionJid({ id: LID }), LID);
  assert.equal(mentionJid(LID), LID);
  assert.equal(mentionJid(null), '');
});

test('mentionOf em grupo normal usa o telefone', () => {
  const target = mentionOf(grupo, LID);
  assert.equal(target.jid, PN);
  assert.equal(target.number, '5511999999999');
  assert.equal(target.text, '@5511999999999');
  // manda os dois lados para o WhatsApp achar de qualquer forma
  assert.deepEqual(target.jids, [PN, LID]);
});

test('mentionOf em grupo LID usa o LID (o telefone não destaca lá)', () => {
  const target = mentionOf(grupoLid, LID);
  assert.equal(target.jid, LID);
  assert.equal(target.number, '46734310932510');
  assert.equal(target.text, '@46734310932510');
  assert.deepEqual(target.jids, [LID, PN]);
});

test('isLidGroup lê o addressingMode da metadata', () => {
  assert.equal(isLidGroup(grupoLid), true);
  assert.equal(isLidGroup(grupo), false);
  assert.equal(isLidGroup(null), false);
});

test('mentionJidsFor mantém o formato do grupo na frente', () => {
  assert.deepEqual(mentionJidsFor(grupo, LID), [PN, LID]);
  assert.deepEqual(mentionJidsFor(grupoLid, LID), [LID, PN]);
});

test('jid sem servidor é completado com @s.whatsapp.net', () => {
  const target = mentionOf({ addressingMode: 'pn', participants: [{ id: LID, phoneNumber: '554792549356' }] }, LID);
  assert.equal(target.jid, '554792549356@s.whatsapp.net');
  assert.equal(target.text, '@554792549356');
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
  assert.deepEqual(options.mentions, [PN, LID]);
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
  assert.deepEqual(options.mentions, [PN, LID, '111222333444555@lid']);
});

test('mute marca pelo formato do grupo (telefone em grupo PN)', async () => {
  const replies = [];
  await mute.handle({
    reply: async (text, options) => { replies.push({ text, options }); },
    groupDoc: { update: async () => {} },
    message: { message: { extendedTextMessage: { text: '.mute', contextInfo: { mentionedJid: [LID] } } } },
    groupMetadata: grupo,
    prefix: '.'
  });

  const [{ text, options }] = replies;
  assert.equal(text, '🔇 @5511999999999 foi silenciado.');
  assert.deepEqual(options.mentions, [PN, LID]);
});

test('mute marca pelo formato do grupo (LID em grupo LID)', async () => {
  const replies = [];
  await mute.handle({
    reply: async (text, options) => { replies.push({ text, options }); },
    groupDoc: { update: async () => {} },
    message: { message: { extendedTextMessage: { text: '.mute', contextInfo: { mentionedJid: [LID] } } } },
    groupMetadata: grupoLid,
    prefix: '.'
  });

  const [{ text, options }] = replies;
  assert.equal(text, '🔇 @46734310932510 foi silenciado.');
  assert.deepEqual(options.mentions, [LID, PN]);
});
