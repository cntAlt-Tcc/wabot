import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_TOKEN = api.token;

const storage = await import('../src/storage.js');
const storageModule = storage.default;

test.after(() => api.close());

test('grava e lê um JSON na pasta remota', async () => {
  await storageModule.writeJsonDocument('config.json', { prefix: '/', dono: '5511999999999' });
  assert.ok(api.files.has('/wabot/config.json'), 'arquivo deveria existir em /wabot');

  const document = await storageModule.readJsonDocument('config.json', {});
  assert.equal(document.prefix, '/');
  assert.equal(document.dono, '5511999999999');
});

test('readJsonDocument devolve o fallback quando o arquivo não existe', async () => {
  const missing = await storageModule.readJsonDocument('nao-existe.json', { ok: false });
  assert.deepEqual(missing, { ok: false });
});

test('writeFile cria via POST quando o PUT retorna 404', async () => {
  const before = api.state.writes;
  await storageModule.writeFile('grupos/novo.json', JSON.stringify({ grupo: true }));
  assert.equal(api.state.writes, before + 1);
  assert.ok(api.files.has('/wabot/grupos/novo.json'));
  assert.ok(api.folders.has('/wabot/grupos'), 'a pasta pai deveria ter sido criada');
});

test('writeFile atualiza pelo PUT quando o arquivo já existe', async () => {
  await storageModule.writeFile('atualiza.json', 'v1');
  const before = api.state.writes;
  await storageModule.writeFile('atualiza.json', 'v2');
  assert.equal(api.state.writes, before + 1);
  assert.equal(await storageModule.readFile('atualiza.json'), 'v2');
});

test('ensureRootFolder cria a pasta raiz', async () => {
  await storageModule.ensureRootFolder();
  assert.ok(api.folders.has('/wabot'));
});

test('cria a cadeia de pastas antes de gravar arquivos aninhados', async () => {
  await storageModule.writeFile('auth/keys/session.json', '{}');
  assert.ok(api.folders.has('/wabot/auth'), 'deveria criar /wabot/auth');
  assert.ok(api.folders.has('/wabot/auth/keys'), 'deveria criar /wabot/auth/keys');
});

test('deleteFile devolve null quando o arquivo não existe', async () => {
  assert.equal(await storageModule.deleteFile('nao-existe-mesmo.json'), null);
  await storageModule.writeFile('apagar.json', '{}');
  assert.ok(api.files.has('/wabot/apagar.json'));
  await storageModule.deleteFile('apagar.json');
  assert.equal(api.files.has('/wabot/apagar.json'), false);
});

test('grava conteúdo grande numa requisição só (a API fatia sozinha)', async () => {
  const big = JSON.stringify({ keys: Array.from({ length: 3000 }, (_, i) => `chave-${i}-${'x'.repeat(30)}`) });
  assert.ok(big.length > 100_000, 'o teste precisa de conteúdo grande');

  await storageModule.writeFile('auth/keys/pre-key.json', big);

  assert.equal(api.files.get('/wabot/auth/keys/pre-key.json'), big, 'sem manifesto de partes');
  assert.equal([...api.files.keys()].filter(key => key.includes('.part')).length, 0);
  assert.equal(await storageModule.readFile('auth/keys/pre-key.json'), big);
});

test('lê quando a API devolve o conteúdo cru no data', async () => {
  await storageModule.writeFile('cru.json', '{"a":1}');
  api.state.contentShape = 'raw';
  try {
    assert.equal(await storageModule.readFile('cru.json'), '{"a":1}');
  } finally {
    api.state.contentShape = 'content';
  }
});

test('lê quando a API devolve o conteúdo no campo json', async () => {
  await storageModule.writeFile('json-campo.json', '{"a":1}');
  api.state.contentShape = 'json';
  try {
    assert.deepEqual(JSON.parse(await storageModule.readFile('json-campo.json')), { a: 1 });
  } finally {
    api.state.contentShape = 'content';
  }
});

test('baixa pelo /storage/download quando o GET só traz metadados', async () => {
  api.state.metadataOnly = true;
  try {
    await storageModule.writeFile('metadados.json', '{"b":2}');
    assert.equal(await storageModule.readFile('metadados.json'), '{"b":2}');
  } finally {
    api.state.metadataOnly = false;
  }
});

test('token inválido dá erro claro, sem tentar login', async () => {
  api.state.expireNextRequest = true;
  await assert.rejects(
    () => storageModule.readFile('config.json'),
    error => {
      assert.match(error.message, /\(401\)/);
      assert.match(error.message, /CONFIG_STORAGE_TOKEN/);
      return true;
    }
  );
});

test('o limite de upload vem do plano da conta', async () => {
  assert.equal(await storageModule.detectLimit(), 104857600);
  assert.equal(storageModule.storageStatus.maxBytes, 104857600);
});

test('413 da API vira erro de gravação', async () => {
  api.state.maxBytes = 10;
  try {
    await assert.rejects(() => storageModule.writeFile('grande-demais.json', 'x'.repeat(50)), /\(413\)/);
  } finally {
    api.state.maxBytes = 0;
  }
});

test('listFolder lista os arquivos da pasta', async () => {
  await storageModule.writeFile('lista/a.json', '{}');
  await storageModule.writeFile('lista/b.json', '{}');
  const items = await storageModule.listFolder('lista');
  assert.deepEqual(items.map(item => item.name).sort(), ['a.json', 'b.json']);
  assert.deepEqual(await storageModule.listFolder('pasta-vazia'), []);
});
