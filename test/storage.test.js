import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';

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

test('writeFile cria o arquivo via POST quando o PUT retorna 404', async () => {
  const before = api.state.writes;
  await storageModule.writeFile('grupos/novo.json', JSON.stringify({ grupo: true }));
  assert.equal(api.state.writes, before + 1);
  assert.ok(api.files.has('/wabot/grupos/novo.json'));
  assert.ok(api.folders.has('/wabot/grupos'), 'a pasta pai deveria ter sido criada');
});

test('ensureRootFolder cria a pasta raiz', async () => {
  await storageModule.ensureRootFolder();
  assert.ok(api.folders.has('/wabot'));
});

test('um 401 renova o token e repete a leitura', async () => {
  await storageModule.readJsonDocument('config.json', {});
  const loginsBefore = api.state.logins;
  api.state.expireNextRequest = true;

  const document = await storageModule.readJsonDocument('config.json', {});
  assert.equal(document.prefix, '/');
  assert.ok(api.state.logins > loginsBefore, 'deveria ter feito login de novo');
});

test('login é single-flight: leituras concorrentes usam um único POST', async () => {
  // Uma nova instância do módulo começa sem token em cache.
  const fresh = (await import('../src/storage.js?singleflight=1')).default;
  const loginsBefore = api.state.logins;

  await Promise.all(Array.from({ length: 10 }, () => fresh.readJsonDocument('config.json', {})));

  assert.equal(api.state.logins - loginsBefore, 1, 'só um login deveria acontecer');
});

test('funciona quando o host só aceita a forma codificada do caminho', async () => {
  const fresh = (await import('../src/storage.js?encoded=1')).default;
  api.state.rejectForm = 'plain';
  try {
    await fresh.writeFile('forma/encoded.json', JSON.stringify({ ok: true }));
    const document = await fresh.readJsonDocument('forma/encoded.json', {});
    assert.deepEqual(document, { ok: true });
  } finally {
    api.state.rejectForm = null;
  }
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

test('grava e lê quando o host guarda o path exatamente como recebeu', async () => {
  api.state.rawPaths = true;
  const fresh = (await import('../src/storage.js?raw=1')).default;
  try {
    await fresh.writeFile('cru/teste.json', '{"a":1}');
    assert.ok(api.files.has('/wabot/cru/teste.json'), 'chave deveria manter a barra inicial');
    const document = await fresh.readJsonDocument('cru/teste.json', {});
    assert.deepEqual(document, { a: 1 }, 'a leitura precisa achar o mesmo arquivo gravado');
  } finally {
    api.state.rawPaths = false;
  }
});

test('cai para o layout plano quando o host não aceita subpastas', async () => {
  api.state.noFolders = true;
  const fresh = (await import('../src/storage.js?flat=1')).default;
  try {
    await fresh.writeFile('auth/creds.json', '{"registered":true}');
    assert.ok(api.files.has('/wabot/auth_creds.json'), 'deveria gravar achatado na raiz');
    const document = await fresh.readJsonDocument('auth/creds.json', {});
    assert.deepEqual(document, { registered: true }, 'a leitura deve usar o mesmo layout');
  } finally {
    api.state.noFolders = false;
  }
});
