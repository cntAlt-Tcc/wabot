import test from 'node:test';
import assert from 'node:assert/strict';
import { BufferJSON, initAuthCreds } from 'baileys';
import { createRemoteAuthState } from '../src/remote-auth-state.js';

function memoryStore() {
  const files = new Map();
  return {
    files,
    read: async path => (files.has(path) ? files.get(path) : null),
    write: async (path, content) => { files.set(path, content); },
    remove: async path => { files.delete(path); }
  };
}

const tick = ms => new Promise(resolve => setTimeout(resolve, ms));

test('cria credenciais novas quando não há nada gravado', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const state = await auth.getState();
  assert.ok(state.creds);
  assert.equal(state.creds.registered, false);
});

test('grava credenciais e chaves e lê de volta com Buffers', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const state = await auth.getState();

  await state.keys.set({
    session: { abc: { buffer: Buffer.from([1, 2, 3]), texto: 'oi' } }
  });
  await auth.saveCreds();
  await auth.flushNow();

  assert.ok(store.files.has('auth/creds.json'));
  assert.ok(store.files.has('auth/keys/session.json'));

  const parsed = JSON.parse(store.files.get('auth/keys/session.json'), BufferJSON.reviver);
  assert.ok(Buffer.isBuffer(parsed.abc.buffer));
  assert.deepEqual([...parsed.abc.buffer], [1, 2, 3]);

  const second = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const restored = await second.getState();
  const keys = await restored.keys.get('session', ['abc', 'nao-existe']);
  assert.equal(keys.abc.texto, 'oi');
  assert.equal(keys['nao-existe'], null);
});

test('set(null) remove a chave do documento', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const state = await auth.getState();

  await state.keys.set({ 'pre-key': { um: { id: 1 }, dois: { id: 2 } } });
  await state.keys.set({ 'pre-key': { um: null } });
  await auth.flushNow();

  const parsed = JSON.parse(store.files.get('auth/keys/pre-key.json'), BufferJSON.reviver);
  assert.deepEqual(Object.keys(parsed), ['dois']);
});

test('gravações são agrupadas: várias chaves geram um único arquivo por categoria', async () => {
  const store = memoryStore();
  let writes = 0;
  const auth = createRemoteAuthState({
    read: store.read,
    write: async (path, content) => { writes += 1; await store.write(path, content); },
    remove: store.remove,
    flushDelayMs: 20
  });
  const state = await auth.getState();

  await state.keys.set({ session: { a: { v: 1 } } });
  await state.keys.set({ session: { b: { v: 2 } } });
  await state.keys.set({ session: { c: { v: 3 } } });
  await auth.flushNow();

  assert.equal(writes, 1, 'as três alterações deveriam virar uma gravação');
});

test('falha de gravação mantém o documento sujo para nova tentativa', async () => {
  const store = memoryStore();
  let fail = true;
  let attempts = 0;
  const auth = createRemoteAuthState({
    read: store.read,
    write: async (path, content) => {
      attempts += 1;
      if (fail) throw new Error('host fora do ar');
      await store.write(path, content);
    },
    remove: store.remove,
    flushDelayMs: 10,
    onError: () => {}
  });
  const state = await auth.getState();
  await state.keys.set({ session: { a: { v: 1 } } });

  await auth.flushNow().catch(() => {});
  const dirtyAfterFailure = await auth.stats();
  assert.equal(dirtyAfterFailure.dirty, 1);

  fail = false;
  await tick(30);
  await auth.flushNow();

  const stats = await auth.stats();
  assert.equal(stats.dirty, 0);
  assert.ok(store.files.has('auth/keys/session.json'));
  assert.ok(attempts >= 2);
});

test('clear deixa credenciais novas gravadas e devolve credenciais novas', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const first = await auth.getState();
  first.creds.registered = true;
  await auth.saveCreds();
  await auth.flushNow();
  assert.ok(store.files.has('auth/creds.json'));

  await auth.clear();

  // O arquivo é reescrito com credenciais novas: apagar sozinho não bastava,
  // porque o host pode responder OK ao DELETE e manter o conteúdo antigo.
  const stored = JSON.parse(store.files.get('auth/creds.json'), BufferJSON.reviver);
  assert.equal(stored.registered, false);

  const state = await auth.getState();
  assert.ok(state.creds);
  assert.equal(state.creds.registered, initAuthCreds().registered);
});

test('clear grava credenciais novas quando o host não apaga o arquivo', async () => {
  const store = memoryStore();
  let removals = 0;
  const auth = createRemoteAuthState({
    read: store.read,
    write: store.write,
    remove: async () => { removals += 1; },
    flushDelayMs: 10
  });
  const state = await auth.getState();
  state.creds.registered = true;
  state.creds.me = { id: '5511999999999:1@s.whatsapp.net' };
  await auth.saveCreds();
  await auth.flushNow();

  await auth.clear();
  assert.ok(removals > 0, 'a remoção deve ser tentada primeiro');

  const stored = JSON.parse(store.files.get('auth/creds.json'), BufferJSON.reviver);
  assert.equal(stored.registered, false, 'o arquivo precisa ficar com credenciais novas');
  assert.equal(stored.me, undefined);

  const restarted = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const restored = await restarted.getState();
  assert.equal(restored.creds.registered, false, 'o próximo boot não pode herdar a sessão antiga');
});

test('clear reseta a memória mesmo quando a remoção falha', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({
    read: store.read,
    write: store.write,
    remove: async () => { throw new Error('delete indisponível'); },
    flushDelayMs: 10
  });
  const state = await auth.getState();
  state.creds.registered = true;
  await auth.saveCreds();
  await auth.flushNow();

  await auth.clear();

  const fresh = await auth.getState();
  assert.equal(fresh.creds.registered, false, 'credenciais em memória precisam ser novas');
  assert.equal((await auth.stats()).hasCreds, false);
});

test('sessão pareada volta registrada depois de um restart', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const state = await auth.getState();

  state.creds.registered = true;
  state.creds.me = { id: '5511999999999:1@s.whatsapp.net', name: 'Bot' };
  await auth.saveCreds();
  await auth.flushNow();

  const second = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const restored = await second.getState();
  assert.equal(restored.creds.registered, true);
  assert.equal(restored.creds.me.id, '5511999999999:1@s.whatsapp.net');

  const check = await second.verify();
  assert.equal(check.ok, true);
  assert.equal(check.registered, true);
  assert.ok(check.bytes > 0);
});

test('verify denuncia quando a API não tem credenciais', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  await auth.getState();
  const result = await auth.verify();
  assert.equal(result.ok, false);
  assert.equal(result.registered, false);
  assert.match(result.error, /não encontrado/);
});

test('credenciais marcadas durante uma gravação não ficam para trás', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const state = await auth.getState();

  state.creds.registered = false;
  const inflight = auth.flushNow();
  state.creds.registered = true;
  await auth.saveCreds();
  await inflight;
  await auth.flushNow();

  const saved = JSON.parse(store.files.get('auth/creds.json'));
  assert.equal(saved.registered, true);
});

test('clear grava credenciais vazias para o próximo boot não herdar a sessão', async () => {
  const store = memoryStore();
  const auth = createRemoteAuthState({ ...store, flushDelayMs: 10 });
  const state = await auth.getState();
  state.creds.registered = true;
  state.creds.me = { id: '5511999999999:1@s.whatsapp.net' };
  await auth.saveCreds();
  await auth.flushNow();

  await auth.clear();
  const saved = JSON.parse(store.files.get('auth/creds.json'));
  assert.equal(saved.registered, false);
  assert.equal(saved.me, undefined);
});

