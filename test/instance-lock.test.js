import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';
process.env.RENDER_INSTANCE_ID = 'teste-container';

const storage = (await import('../src/storage.js')).default;
const instance = await import('../src/utils/instance.js');

test.after(async () => {
  await instance.releaseInstance();
  api.close();
});

test('trava recente de outra instância bloqueia a conexão', async () => {
  await storage.writeJsonDocument('instance.json', { id: 'outra-instancia', at: Date.now(), pid: 1 });

  const claim = await instance.claimInstance();
  assert.equal(claim.ok, false);
  assert.equal(claim.owner.id, 'outra-instancia');
});

test('trava parada há mais de 40s é assumida (deploy que morreu sem liberar)', async () => {
  await storage.writeJsonDocument('instance.json', {
    id: 'instancia-morta',
    at: Date.now() - 41_000,
    pid: 1
  });

  const claim = await instance.claimInstance();
  assert.equal(claim.ok, true);
  assert.equal(instance.isInstanceOwner(), true);
});
