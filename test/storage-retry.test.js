import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

process.env.CONFIG_STORAGE_TIMEOUT_MS = '300';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

const storage = (await import('../src/storage.js')).default;

test.after(() => api.close());

test('gravação que estoura o tempo é repetida e concluída', async () => {
  api.state.hangNextWrites = 1;

  await storage.writeFile('retry.txt', 'conteudo');
  assert.equal(await storage.readFile('retry.txt'), 'conteudo');
});

test('leitura também se recupera de um estouro de tempo', async () => {
  api.state.hangNextWrites = 1;

  assert.equal(await storage.readFile('retry.txt'), 'conteudo');
});
