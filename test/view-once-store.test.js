import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

const { getViewOnceMedia, saveViewOnceMedia } = await import('../src/utils/view-once-store.js');

test.after(() => api.close());

test('guarda e devolve o descritivo da mídia de visualização única', async () => {
  await saveViewOnceMedia('MSG1', {
    type: 'image',
    mimetype: 'image/jpeg',
    url: 'https://exemplo/1',
    directPath: '/v/1',
    mediaKey: Buffer.from('chave').toString('base64')
  });

  const item = await getViewOnceMedia('MSG1');
  assert.equal(item.type, 'image');
  assert.equal(item.url, 'https://exemplo/1');
  assert.equal(item.directPath, '/v/1');
});

test('id desconhecido devolve null', async () => {
  assert.equal(await getViewOnceMedia('NAO_EXISTE'), null);
});
