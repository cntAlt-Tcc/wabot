import test from 'node:test';
import assert from 'node:assert/strict';
import pollCommand from '../src/commands/member/poll.js';
import groupModeCommand from '../src/commands/admin/groupmode.js';
import warnCommand from '../src/commands/admin/warn.js';
import unwarnCommand from '../src/commands/admin/unwarn.js';
import warnsCommand from '../src/commands/member/warns.js';
import autoReplyCommand from '../src/commands/admin/autoreply.js';
import { handleAutoReply } from '../src/handler.js';

function fakeGroupDoc() {
  const data = { onlyAdmins: false, warnings: {} };
  return {
    data,
    async read() { return data; },
    async update(mutator) { mutator(data); }
  };
}

test('poll cria enquete nativa com as opções fornecidas', async () => {
  let sent;
  await pollCommand.handle({
    reply: async () => assert.fail('não deveria responder com erro'),
    send: async (...args) => { sent = args; },
    message: { key: { id: 'm1' } },
    fullArgs: 'Qual horário? | 18h | 20h',
    prefix: '/'
  });

  assert.deepEqual(sent[0], {
    poll: { name: 'Qual horário?', values: ['18h', '20h'], selectableCount: 1 }
  });
  assert.equal(sent[1].quoted.key.id, 'm1');
});

test('poll rejeita pergunta sem duas opções', async () => {
  let reply;
  await pollCommand.handle({
    reply: async value => { reply = value; },
    send: async () => assert.fail('não deveria enviar enquete'),
    message: {},
    fullArgs: 'Escolha | uma',
    prefix: '/'
  });
  assert.match(reply, /2 a 12 opções/);
});

test('modo de grupo sincroniza o estado local e evita chamada redundante', async () => {
  const groupDoc = fakeGroupDoc();
  const updates = [];
  const replies = [];
  const context = {
    reply: async value => replies.push(value),
    args: ['fechar'],
    groupDoc,
    socket: { groupSettingUpdate: async (...args) => updates.push(args) },
    jid: 'grupo@g.us',
    isBotAdmin: true,
    prefix: '/'
  };

  await groupModeCommand.handle(context);
  await groupModeCommand.handle(context);

  assert.deepEqual(updates, [['grupo@g.us', 'announcement']]);
  assert.equal(groupDoc.data.onlyAdmins, true);
  assert.match(replies[1], /já está fechado/);
});

test('advertências incrementam, decrementam e podem ser consultadas no grupo', async () => {
  const groupDoc = fakeGroupDoc();
  const targetJid = '5511999999999@s.whatsapp.net';
  const message = {
    message: {
      extendedTextMessage: {
        contextInfo: { mentionedJid: [targetJid] }
      }
    }
  };
  const replies = [];
  const context = {
    reply: async (...args) => replies.push(args),
    message,
    groupDoc,
    prefix: '/'
  };

  await warnCommand.handle(context);
  await warnCommand.handle(context);
  assert.equal(groupDoc.data.warnings['5511999999999'].count, 2);

  await unwarnCommand.handle(context);
  assert.equal(groupDoc.data.warnings['5511999999999'].count, 1);

  await warnsCommand.handle({
    ...context,
    sender: { number: '5511888888888', jid: '5511888888888@s.whatsapp.net' }
  });
  assert.match(replies.at(-1)[0], /tem \*1\* advertência/);
});

test('resposta automática é exata, ignora comandos e respeita ativação', async () => {
  const doc = {
    enabled: false,
    autoReplies: [{ trigger: 'bom dia', response: 'Bom dia!' }],
    async read() { return { autoReplyEnabled: this.enabled, autoReplies: this.autoReplies }; }
  };
  let sent = 0;
  const context = {
    sock: { sendMessage: async () => { sent += 1; } },
    message: { key: { id: 'm1' } },
    jid: 'grupo@g.us',
    doc,
    prefix: '/'
  };

  assert.equal(await handleAutoReply({ ...context, text: 'bom dia' }), false);
  doc.enabled = true;
  assert.equal(await handleAutoReply({ ...context, text: '/ping' }), false);
  assert.equal(await handleAutoReply({ ...context, text: 'Bom Dia' }), true);
  assert.equal(sent, 1);
});

test('admin cadastra e remove gatilho de resposta automática', async () => {
  const groupDoc = fakeGroupDoc();
  const replies = [];
  const context = {
    reply: async value => replies.push(value),
    args: ['add', 'oi', '|', 'Olá!'],
    fullArgs: 'add oi | Olá!',
    groupDoc,
    prefix: '/'
  };

  await autoReplyCommand.handle(context);
  assert.deepEqual(groupDoc.data.autoReplies, [{ trigger: 'oi', response: 'Olá!' }]);

  await autoReplyCommand.handle({
    ...context,
    args: ['remove', 'oi'],
    fullArgs: 'remove oi'
  });
  assert.deepEqual(groupDoc.data.autoReplies, []);
  assert.equal(replies.length, 2);
});
