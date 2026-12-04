import test from 'node:test';
import assert from 'node:assert/strict';
import { createDocument } from '../src/utils/document.js';

function fakeStore() {
  const files = new Map();
  let failures = 0;
  return {
    files,
    failNext(count = 1) { failures = count; },
    async readJsonDocument(name, fallback) {
      if (!files.has(name)) return fallback;
      return JSON.parse(files.get(name));
    },
    async writeJsonDocument(name, document) {
      if (failures > 0) {
        failures -= 1;
        throw new Error('host fora do ar');
      }
      files.set(name, JSON.stringify(document));
    }
  };
}

const tick = ms => new Promise(resolve => setTimeout(resolve, ms));
const silent = { info: () => {}, warn: () => {}, error: () => {}, success: () => {} };

test('read devolve os valores padrão sem gravar nada', async () => {
  const store = fakeStore();
  const document = createDocument('config.json', () => ({ prefix: '/' }), { store, log: silent });
  const value = await document.read();
  assert.deepEqual(value, { prefix: '/' });
  assert.equal(store.files.size, 0);
});

test('update aplica na memória e persiste no flush', async () => {
  const store = fakeStore();
  const document = createDocument('config.json', () => ({ prefix: '/' }), { store, log: silent, flushDelayMs: 5 });
  await document.update(current => { current.prefix = '!'; });
  await document.flush();

  assert.equal((await document.read()).prefix, '!');
  assert.deepEqual(JSON.parse(store.files.get('config.json')), { prefix: '!' });
});

test('documento lê o que já estava gravado', async () => {
  const store = fakeStore();
  store.files.set('config.json', JSON.stringify({ prefix: '#' }));
  const document = createDocument('config.json', () => ({ prefix: '/' }), { store, log: silent });
  assert.equal((await document.read()).prefix, '#');
});

test('falha de gravação mantém o documento sujo e repete depois', async () => {
  const store = fakeStore();
  const document = createDocument('config.json', () => ({ prefix: '/' }), { store, log: silent, flushDelayMs: 5 });

  store.failNext(1);
  await document.update(current => { current.prefix = '?'; });
  await document.flush();

  assert.equal(document.isDirty, true);

  await document.flush();
  assert.equal(document.isDirty, false);
  assert.deepEqual(JSON.parse(store.files.get('config.json')), { prefix: '?' });
});

test('flushNow propaga falha de persistência e permite tentar novamente', async () => {
  const store = fakeStore();
  const document = createDocument('imagem.json', () => ({ data: '' }), { store, log: silent });
  store.failNext();
  await document.update(current => { current.data = 'imagem'; });

  await assert.rejects(document.flushNow(), /host fora do ar/);
  assert.equal(document.isDirty, true);

  await document.flushNow();
  assert.equal(document.isDirty, false);
  assert.deepEqual(JSON.parse(store.files.get('imagem.json')), { data: 'imagem' });
});

test('várias atualizações seguidas viram uma única gravação', async () => {
  const store = fakeStore();
  let writes = 0;
  const counting = {
    ...store,
    async writeJsonDocument(name, value) {
      writes += 1;
      await store.writeJsonDocument(name, value);
    }
  };
  const document = createDocument('config.json', () => ({ n: 0 }), { store: counting, log: silent, flushDelayMs: 10 });

  await document.update(current => { current.n = 1; });
  await document.update(current => { current.n = 2; });
  await document.update(current => { current.n = 3; });
  await tick(30);
  await document.flush();

  assert.equal(writes, 1);
  assert.equal(JSON.parse(store.files.get('config.json')).n, 3);
});
