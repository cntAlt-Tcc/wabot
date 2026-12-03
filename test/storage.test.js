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

test('fatia documentos maiores que o limite da API', async () => {
  api.state.maxBytes = 4096;
  const fresh = (await import('../src/storage.js?chunk=1')).default;
  try {
    const big = JSON.stringify({ keys: Array.from({ length: 300 }, (_, i) => `chave-${i}-${'x'.repeat(30)}`) });
    assert.ok(big.length > 8000, 'o teste precisa de conteúdo grande');

    await fresh.writeFile('auth/keys/pre-key.json', big);

    const manifest = JSON.parse(api.files.get('/wabot/auth/keys/pre-key.json'));
    assert.ok(manifest.__wabot_chunks > 1, 'deveria virar um manifesto com partes');
    assert.ok(
      [...api.files.keys()].some(key => /pre-key\.json\.[a-z0-9]+\.part0$/.test(key)),
      'deveria existir a primeira parte da geração atual'
    );

    assert.equal(await fresh.readFile('auth/keys/pre-key.json'), big);

    const restarted = (await import('../src/storage.js?chunk2=1')).default;
    assert.equal(await restarted.readFile('auth/keys/pre-key.json'), big, 'outro processo lê o mesmo conteúdo');
  } finally {
    api.state.maxBytes = 0;
  }
});

test('reduz as partes quando o limite em cache está errado', async () => {
  api.state.maxBytes = 2048;
  api.files.set('/wabot/limits.json', JSON.stringify({ maxBytes: 100000 }));
  const fresh = (await import('../src/storage.js?heal=1')).default;
  try {
    const big = 'y'.repeat(9000);
    await fresh.writeFile('grande.json', big);
    assert.equal(await fresh.readFile('grande.json'), big);
  } finally {
    api.state.maxBytes = 0;
  }
});

test('apagar documento fatiado remove as partes', async () => {
  api.state.maxBytes = 2048;
  const fresh = (await import('../src/storage.js?del=1')).default;
  try {
    const big = 'z'.repeat(5000);
    await fresh.writeFile('apagar-grande.json', big);
    assert.ok([...api.files.keys()].some(key => key.startsWith('/wabot/apagar-grande.json.')));
    await fresh.deleteFile('apagar-grande.json');
    assert.equal(api.files.has('/wabot/apagar-grande.json'), false);
    assert.equal([...api.files.keys()].filter(key => key.startsWith('/wabot/apagar-grande.json.')).length, 0);
  } finally {
    api.state.maxBytes = 0;
  }
});

test('troca de geração não mistura conteúdo e limpa as partes antigas', async () => {
  api.state.maxBytes = 2048;
  const fresh = (await import('../src/storage.js?gen=1')).default;
  try {
    await fresh.writeFile('geracao.json', 'a'.repeat(6000));
    await fresh.writeFile('geracao.json', 'b'.repeat(5000));

    const parts = [...api.files.keys()].filter(key => key.startsWith('/wabot/geracao.json.'));
    assert.equal(new Set(parts).size, parts.length);
    assert.ok(parts.length > 0);
    assert.equal(parts.filter(key => key.endsWith('.part0')).length, 1, 'só uma geração ativa');
    assert.equal(await fresh.readFile('geracao.json'), 'b'.repeat(5000));

    await fresh.writeFile('geracao.json', 'curto');
    assert.equal(await fresh.readFile('geracao.json'), 'curto');
    assert.equal(
      [...api.files.keys()].filter(key => key.startsWith('/wabot/geracao.json.')).length,
      0,
      'arquivo pequeno deveria apagar as partes'
    );
  } finally {
    api.state.maxBytes = 0;
  }
});

test('acha a URL certa quando o host usa o path da URL literalmente', async () => {
  api.state.strictPaths = true;
  const fresh = (await import('../src/storage.js?strict=1')).default;
  try {
    await fresh.writeFile('auth/creds.json', '{"registered":true}');
    assert.equal(await fresh.readFile('auth/creds.json'), '{"registered":true}');
    assert.match(String(fresh.storageStatus.urlForm), /absoluta na URL/);

    // O caso que falhava em produção: a segunda gravação não achava o arquivo.
    await fresh.writeFile('auth/creds.json', '{"registered":false}');
    assert.equal(await fresh.readFile('auth/creds.json'), '{"registered":false}');

    const restarted = (await import('../src/storage.js?strict2=1')).default;
    assert.equal(await restarted.readFile('auth/creds.json'), '{"registered":false}');
  } finally {
    api.state.strictPaths = false;
  }
});

test('lê o conteúdo quando a API devolve metadados com content', async () => {
  const fresh = (await import('../src/storage.js?wrap=1')).default;
  await fresh.writeFile('envelope.json', '{"a":1}');
  assert.equal(await fresh.readFile('envelope.json'), '{"a":1}');
  // A gravação seguinte tem que achar o mesmo arquivo, não criar outro.
  await fresh.writeFile('envelope.json', '{"a":2}');
  assert.equal(await fresh.readFile('envelope.json'), '{"a":2}');
});

test('baixa o arquivo quando o GET devolve só metadados', async () => {
  api.state.metadataOnly = true;
  const fresh = (await import('../src/storage.js?meta=1')).default;
  try {
    await fresh.writeFile('metadados.json', '{"b":2}');
    assert.equal(await fresh.readFile('metadados.json'), '{"b":2}');
  } finally {
    api.state.metadataOnly = false;
  }
});

test('gravação não falha quando a conferência não bate', async () => {
  api.state.bogusRead = true;
  const fresh = (await import('../src/storage.js?bogus=1')).default;
  try {
    await fresh.writeFile('conferencia.json', 'novo');
    assert.ok(fresh.storageStatus.verifyError, 'deveria registrar o aviso de conferência');
    assert.ok(api.files.has('/wabot/conferencia.json'), 'o arquivo existe mesmo assim');
  } finally {
    api.state.bogusRead = false;
  }
});
