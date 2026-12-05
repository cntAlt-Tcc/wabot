import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';
process.env.RENDER_INSTANCE_ID = 'teste-container';

const instance = await import('../src/utils/instance.js');
const { attachHandlers } = await import('../src/handler.js');
const { recentMessages, runtime } = await import('../src/runtime.js');

test.after(async () => {
  await instance.releaseInstance();
  api.close();
});

function fakeSock() {
  const handlers = new Map();
  const sent = [];
  return {
    handlers,
    sent,
    user: { id: '27785779785:6@s.whatsapp.net' },
    ev: { on: (name, handler) => { handlers.set(name, handler); } },
    readMessages() {},
    async sendMessage(jid, content) {
      sent.push({ jid, content });
      return { key: { id: 'enviada' } };
    },
    async groupMetadata() {
      throw new Error('sem grupos neste teste');
    }
  };
}

// Cobre o caminho real de uma mensagem recebida: ReferenceError dentro do
// handleMessage virava "Erro ao processar mensagem" no log e derrubava tudo.
test('mensagem recebida passa pelo handler e entra no chat do painel', async () => {
  await instance.claimInstance();
  runtime.connectedAt = 0;

  const sock = fakeSock();
  const errors = [];
  attachHandlers(sock, { logger: { info() {}, warn() {}, error: message => errors.push(message) } });

  const upsert = sock.handlers.get('messages.upsert');
  assert.ok(upsert, 'attachHandlers precisa escutar messages.upsert');

  await upsert({
    type: 'notify',
    messages: [{
      key: { remoteJid: '5511988887777@s.whatsapp.net', fromMe: false, id: `teste-${Date.now()}` },
      message: { conversation: 'oi, bot' },
      pushName: 'Ana',
      messageTimestamp: Math.floor(Date.now() / 1000)
    }]
  });

  assert.deepEqual(errors, [], 'não pode registrar erro ao processar a mensagem');

  const [latest] = recentMessages(1);
  assert.equal(latest.text, 'oi, bot');
  assert.equal(latest.fromName, 'Ana');
  assert.equal(latest.chatName, 'Ana');
  assert.equal(latest.kind, 'texto');
  assert.equal(latest.fromMe, false);
  assert.equal(latest.chatJid, '5511988887777@s.whatsapp.net');
});
