import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

const stats = await import('../src/utils/stats.js');

test.after(() => api.close());

test('conta comandos por nome e por usuário', async () => {
  await stats.trackCommand('menu', '5511999999999');
  await stats.trackCommand('menu', '5511999999999');
  await stats.trackCommand('ping', '5511888888888');

  const { total, commands, users } = await stats.commandStats();
  assert.equal(total, 3);
  assert.deepEqual(commands.map(entry => [entry.name, entry.count]), [['menu', 2], ['ping', 1]]);
  assert.deepEqual(users.map(user => [user.number, user.count]), [
    ['5511999999999', 2],
    ['5511888888888', 1]
  ]);
  assert.equal(await stats.userCommandCount('5511999999999'), 2);
});

test('sem comando não grava nada', async () => {
  const before = await stats.commandStats();
  await stats.trackCommand('', '5511999999999');
  const after = await stats.commandStats();
  assert.equal(after.total, before.total);
});
