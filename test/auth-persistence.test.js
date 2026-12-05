import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

// Caminho real de produção: credenciais e chaves indo e voltando pela API de
// arquivos. É o que decide se um deploy do Render pede QR Code ou não.
let api;

test.after(async () => {
  await api?.close();
});

test('sessão pareada sobrevive a um restart pela API de arquivos', async () => {
  api = await startFakeApi();
  process.env.CONFIG_STORAGE_API_URL = api.url;
  process.env.CONFIG_STORAGE_USERNAME = 'teste';
  process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

  const { createStorageAuthState } = await import('../src/remote-auth-state.js');

  const first = createStorageAuthState();
  const state = await first.getState();
  state.creds.registered = true;
  state.creds.me = { id: '5511999999999:1@s.whatsapp.net', name: 'Bot' };
  await state.keys.set({ session: { contato: { buffer: Buffer.from([9, 8, 7]) } } });
  await first.saveCreds();
  await first.flushNow();

  const check = await first.verify();
  assert.equal(check.ok, true, check.error || '');
  assert.equal(check.registered, true);

  const second = createStorageAuthState();
  const restored = await second.getState();
  assert.equal(restored.creds.registered, true);
  assert.equal(restored.creds.me.id, '5511999999999:1@s.whatsapp.net');

  const keys = await restored.keys.get('session', ['contato']);
  assert.ok(Buffer.isBuffer(keys.contato.buffer));
  assert.deepEqual([...keys.contato.buffer], [9, 8, 7]);
});

test('depois de um flush vazio as gravações seguintes continuam valendo', async () => {
  const { createStorageAuthState } = await import('../src/remote-auth-state.js');
  const auth = createStorageAuthState();
  const state = await auth.getState();

  await auth.flushNow(); // nada sujo: não pode travar o flush para sempre

  state.creds.registered = true;
  state.creds.me = { id: '5511888888888:2@s.whatsapp.net' };
  await auth.saveCreds();
  await auth.flushNow();

  const check = await auth.verify();
  assert.equal(check.registered, true);
});
