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
});

test('trava antiga é assumida por outra instância', async () => {
  const storage = (await import('../src/storage.js')).default;
  await storage.writeJsonDocument('instance.json', { id: 'instancia-morta', at: 1, pid: 999 });

  const terceira = await import('../src/utils/instance.js?terceira');
  assert.equal((await terceira.claimInstance()).ok, true);
  assert.equal(terceira.isInstanceOwner(), true);
});
