import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { createGroupImageManager } from '../src/utils/group-images.js';

function memoryStore() {
  const files = new Map();
  return {
    files,
    async readJsonDocument(name, fallback) {
      return files.has(name) ? JSON.parse(files.get(name)) : structuredClone(fallback);
    },
    async writeJsonDocument(name, value) {
      files.set(name, JSON.stringify(value));
    }
  };
}

async function sampleImage() {
  return sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 30, g: 100, b: 200 }
    }
  }).jpeg().toBuffer();
}

test('imagem por grupo persiste remotamente, separa grupos e permite remover', async () => {
  const store = memoryStore();
  const manager = createGroupImageManager({ store, log: { warn() {} } });
  const image = await sampleImage();

  await manager.saveGroupImage('grupo-a@g.us', 'welcome', image, 'image/jpeg');
  await manager.saveGroupImage('grupo-b@g.us', 'welcome', image, 'image/jpeg');

  assert.equal((await manager.getGroupImage('grupo-a@g.us', 'welcome')).buffer.toString('hex'), image.toString('hex'));
  assert.equal((await manager.getGroupImage('grupo-b@g.us', 'welcome')).mimeType, 'image/jpeg');
  assert.equal(store.files.size, 2);

  await manager.removeGroupImage('grupo-a@g.us', 'welcome');
  assert.equal(await manager.getGroupImage('grupo-a@g.us', 'welcome'), null);
  assert.ok(await manager.getGroupImage('grupo-b@g.us', 'welcome'));
});
