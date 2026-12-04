import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

test.after(() => api.close());

test('a primeira instância assume e a segunda fica de fora', async () => {
  const primeira = await import('../src/utils/instance.js?primeira');
  const segunda = await import('../src/utils/instance.js?segunda');

  assert.equal((await primeira.claimInstance()).ok, true);
  const resultado = await segunda.claimInstance();
  assert.equal(resultado.ok, false, 'a segunda não pode conectar');
  assert.ok(resultado.owner.id, 'deve informar quem está ativo');
  assert.equal(primeira.isInstanceOwner(), true);
  assert.equal(segunda.isInstanceOwner(), false);
  await primeira.releaseInstance();
});

test('encerramento libera a trava para a nova instância do redeploy', async () => {
  const antiga = await import('../src/utils/instance.js?antiga');
  const nova = await import('../src/utils/instance.js?nova');

  assert.equal((await antiga.claimInstance()).ok, true);
  assert.equal((await nova.claimInstance()).ok, false);
  assert.equal(await antiga.releaseInstance(), true);
  assert.equal((await nova.claimInstance()).ok, true);
  assert.equal(nova.isInstanceOwner(), true);
  await nova.releaseInstance();
});

test('instância antiga não apaga uma trava que já pertence a outra', async () => {
  const antiga = await import('../src/utils/instance.js?antiga-nao-apaga');
  const storage = (await import('../src/storage.js')).default;

  assert.equal((await antiga.claimInstance()).ok, true);
  await storage.writeJsonDocument('instance.json', { id: 'outra-instancia', at: Date.now() });
  assert.equal(await antiga.releaseInstance(), false);
  assert.equal((await storage.readJsonDocument('instance.json', null)).id, 'outra-instancia');
});

test('trava antiga é assumida por outra instância', async () => {
  const storage = (await import('../src/storage.js')).default;
  await storage.writeJsonDocument('instance.json', { id: 'instancia-morta', at: 1, pid: 999 });

  const terceira = await import('../src/utils/instance.js?terceira');
  assert.equal((await terceira.claimInstance()).ok, true);
  assert.equal(terceira.isInstanceOwner(), true);
  await terceira.releaseInstance();
});
