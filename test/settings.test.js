import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

const settings = await import('../src/settings.js');

test.after(() => api.close());

test('bot começa ligado e .botoff/.boton alternam', async () => {
  assert.equal((await settings.readSettings()).botEnabled, true);

  await settings.updateSettings(current => { current.botEnabled = false; });
  assert.equal((await settings.readSettings()).botEnabled, false);

  await settings.updateSettings(current => { current.botEnabled = true; });
  assert.equal((await settings.readSettings()).botEnabled, true);
});

test('config antiga sem botEnabled continua ligada', async () => {
  const storage = (await import('../src/storage.js')).default;
  await storage.writeJsonDocument('config.json', { botName: 'Antigo', prefix: '.', ownerNumbers: [] });
  const storageModule = storage;
  await storageModule.readJsonDocument('config.json', {});
  // a leitura normaliza o que veio do armazenamento
  const current = await settings.readSettings();
  assert.equal(current.botEnabled, true);
});
