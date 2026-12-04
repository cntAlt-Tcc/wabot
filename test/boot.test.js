import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';
process.env.BOT_SKIP_CONNECT = '1';

const bot = await import('../src/bot.js');
const { getRegistry } = await import('../src/commands.js');

test.after(() => api.close());

test('subir o bot carrega os comandos sem erro de referência', async () => {
  await bot.startServices();
  const registry = await getRegistry();
  assert.ok(registry.list.length > 50, 'esperava todos os comandos carregados');
  assert.deepEqual(registry.errors, []);
});
