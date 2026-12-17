import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

process.env.CONFIG_STORAGE_TIMEOUT_MS = '300';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_TOKEN = api.token;

const storage = (await import('../src/storage.js')).default;

test.after(() => api.close());

test('gravação que estoura o tempo é repetida e concluída', async () => {
  await storage.writeFile('retry.txt', 'conteudo');

  api.state.hangNextWrites = 1;
  await storage.writeFile('retry.txt', 'conteudo novo');
  assert.equal(await storage.readFile('retry.txt'), 'conteudo novo');
});

test('criação que estoura o tempo também se recupera', async () => {
  api.state.hangNextWrites = 1;
  await storage.writeFile('retry-novo.txt', 'primeiro');
  assert.equal(await storage.readFile('retry-novo.txt'), 'primeiro');
});

test('leitura também se recupera de um estouro de tempo', async () => {
  api.state.hangNextReads = 1;
  assert.equal(await storage.readFile('retry.txt'), 'conteudo novo');
});
