import test from 'node:test';
import assert from 'node:assert/strict';
import { startFakeApi } from './fake-api.js';

const api = await startFakeApi();
process.env.CONFIG_STORAGE_API_URL = api.url;
process.env.CONFIG_STORAGE_USERNAME = 'teste';
process.env.CONFIG_STORAGE_PASSWORD = 'senha-teste';
process.env.CONFIG_PANEL_PASSWORD = 'senha-do-painel';
process.env.CONFIG_SESSION_SECRET = 'segredo-de-teste';
process.env.CONFIG_OWNER_NUMBER = '5511999999999';

const { createApp } = await import('../src/web/app.js');
const settings = await import('../src/settings.js');
const runtime = await import('../src/runtime.js');

let startedCount = 0;
const app = createApp({ ensureStarted: async () => { startedCount += 1; } });
const server = app.listen(0, '127.0.0.1');
await new Promise(resolve => server.once('listening', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

test.after(async () => {
  await new Promise(resolve => server.close(resolve));
  await api.close();
});

async function login(password = 'senha-do-painel') {
  const response = await fetch(`${base}/painel/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ password }),
    redirect: 'manual'
  });
  const setCookie = response.headers.get('set-cookie') || '';
  return { response, cookie: setCookie.split(';')[0] };
}

async function get(path, cookie) {
  return fetch(`${base}${path}`, { headers: cookie ? { cookie } : {}, redirect: 'manual' });
}

async function postJson(path, body, cookie) {
  return fetch(`${base}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: JSON.stringify(body),
    redirect: 'manual'
  });
}

test('/painel sem sessão redireciona para o login', async () => {
  const response = await get('/painel');
  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), '/painel/login');
});

test('/api/status sem sessão responde 401', async () => {
  const response = await get('/api/status');
  assert.equal(response.status, 401);
  const body = await response.json();
  assert.equal(body.ok, false);
});

test('página de login é servida', async () => {
  const response = await get('/painel/login');
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Entrar no painel/);
  assert.match(html, /type="password"/);
  assert.match(html, /WaBot/);
});

test('senha errada não cria sessão', async () => {
  const { response, cookie } = await login('senha-errada');
  assert.equal(response.status, 401);
  assert.equal(cookie, '');
});

test('senha certa cria cookie e libera o painel', async () => {
  const { response, cookie } = await login();
  assert.equal(response.status, 302);
  assert.match(cookie, /^wabot_session=/);

  const panel = await get('/painel', cookie);
  assert.equal(panel.status, 200);
  const html = await panel.text();
  assert.match(html, /Conectar número/);
  assert.match(html, /Configurações/);
  assert.match(html, /Imagens do WhatsApp/);
  assert.match(html, /Logs/);
  assert.match(html, /Armazenamento/);
});

test('/api/status devolve status, configurações e armazenamento', async () => {
  const { cookie } = await login();
  const response = await get('/api/status', cookie);
  assert.equal(response.status, 200);

  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(typeof body.status.uptimeSeconds, 'number');
  assert.equal(body.settings.prefix, '/');
  assert.equal(body.settings.botName, 'WaBot');
  assert.equal(body.settings.ownerName, 'Dono');
  assert.ok(body.settings.ownerNumbers.includes('5511999999999'));
  assert.deepEqual(body.images, {
    menu: false, menumemb: false, menuadm: false, menudono: false, menusalas: false,
    welcome: false, leave: false
  });
  assert.equal(body.storage.root, '/wabot');
});

test('POST /api/settings grava e reflete no /api/status', async () => {
  const { cookie } = await login();
  const response = await postJson('/api/settings', {
    botName: 'Bot de Teste',
    ownerName: 'Vitor',
    prefix: '!',
    ownerNumbers: ['5511988888888'],
    selfMode: true,
    readMessages: true
  }, cookie);

  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.settings.botName, 'Bot de Teste');
  assert.equal(body.settings.ownerName, 'Vitor');
  assert.equal(body.settings.prefix, '!');
  assert.equal(body.settings.selfMode, true);

  await settings.flushSettings();
  assert.ok(api.files.has('/wabot/config.json'), 'config.json deveria estar na pasta remota');
  const stored = JSON.parse(api.files.get('/wabot/config.json'));
  assert.equal(stored.botName, 'Bot de Teste');
  assert.equal(stored.ownerName, 'Vitor');
  assert.deepEqual(stored.ownerNumbers, ['5511988888888']);

  const status = await (await get('/api/status', cookie)).json();
  assert.equal(status.settings.prefix, '!');
});

test('prefixo com mais de 3 caracteres é recusado', async () => {
  const { cookie } = await login();
  const response = await postJson('/api/settings', { prefix: '....' }, cookie);
  assert.equal(response.status, 400);
});

test('upload de imagem grava remotamente e permite remover pelo painel', async () => {
  const { cookie } = await login();
  const image = Buffer.from([0xff, 0xd8, 0xff, 0x00]);
  const upload = await fetch(`${base}/api/settings/images/menu`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'image/jpeg' },
    body: image
  });
  assert.equal(upload.status, 200);
  assert.equal((await upload.json()).image.mimeType, 'image/jpeg');

  await settings.flushSettings();
  const stored = JSON.parse(api.files.get('/wabot/images/menu.json'));
  assert.equal(Buffer.from(stored.data, 'base64').toString('hex'), image.toString('hex'));

  const status = await (await get('/api/status', cookie)).json();
  assert.equal(status.images.menu, true);

  const removed = await fetch(`${base}/api/settings/images/menu`, {
    method: 'DELETE',
    headers: { cookie }
  });
  assert.equal(removed.status, 200);
  assert.equal((await removed.json()).images.menu, false);
});

test('upload recusa dados que não correspondem a uma imagem permitida', async () => {
  const { cookie } = await login();
  const response = await fetch(`${base}/api/settings/images/menu`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'image/png' },
    body: Buffer.from('não é PNG')
  });
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, /Formato inválido/);
});

test('/api/logs devolve apenas linhas novas', async () => {
  const { cookie } = await login();
  const first = await (await get('/api/logs?since=0', cookie)).json();
  assert.equal(first.ok, true);
  assert.ok(Array.isArray(first.lines));

  const lastAt = first.lines.length ? first.lines[first.lines.length - 1].at : Date.now();
  const second = await (await get('/api/logs?since=' + lastAt, cookie)).json();
  assert.equal(second.ok, true);
  assert.ok(second.lines.every(line => line.at > lastAt));
});

test('/on chama a inicialização e conta o keep-alive', async () => {
  const before = runtime.getStatus().keepAlive.pings;
  const response = await fetch(`${base}/on`);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.equal(startedCount, 1);
  assert.ok(runtime.getStatus().keepAlive.pings > before);
});

test('POST /api/storage/test faz o round-trip de gravar, ler e apagar', async () => {
  const { cookie } = await login();
  const response = await postJson('/api/storage/test', {}, cookie);
  assert.equal(response.status, 200);

  const body = await response.json();
  assert.equal(body.ok, true, JSON.stringify(body.steps));
  assert.equal(body.root, '/wabot');
  assert.deepEqual(body.steps.map(step => step.name), [
    'gravar', 'ler de volta', 'conteúdo confere',
    'atualizar', 'ler o atualizado', 'atualização confere',
    'apagar', 'medir limite'
  ]);
  assert.ok(body.steps.every(step => step.ok), JSON.stringify(body.steps));
  assert.ok(body.maxBytes > 0, 'deveria reportar o limite por arquivo');
});

test('pareamento recusa número inválido antes de abrir o socket', async () => {
  const { cookie } = await login();
  const response = await postJson('/api/connect/pairing', { number: '123' }, cookie);
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.match(body.error, /DDI/);
});

test('logout limpa a sessão', async () => {
  const { cookie } = await login();
  const response = await fetch(`${base}/painel/logout`, {
    method: 'POST',
    headers: { cookie },
    redirect: 'manual'
  });
  assert.equal(response.status, 302);
  assert.match(response.headers.get('set-cookie'), /Max-Age=0/);
});

test('/api/overview junta status, donos, grupos e diagnóstico', async () => {
  const { cookie } = await login();
  const response = await get('/api/overview', cookie);
  assert.equal(response.status, 200);

  const body = await response.json();
  assert.equal(body.ok, true);
  assert.ok(Array.isArray(body.status.hourly), 'o painel desenha o gráfico por hora');
  assert.ok(body.owners.length > 0);
  assert.equal(body.owners[0].principal, true);
  assert.ok(body.owners.some(owner => owner.number === '5511999999999'));
  // Sem conexão o painel ainda responde, só avisa que não há grupos.
  assert.equal(body.groups.available, false);
  assert.ok(body.groups.error);
  assert.equal(body.diagnostics.ffmpeg.ok, true);
  assert.equal(typeof body.diagnostics.commands.total, 'number');
});

test('POST /api/tools/reload recarrega os comandos', async () => {
  const { cookie } = await login();
  const response = await postJson('/api/tools/reload', {}, cookie);
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.ok, true);
  assert.ok(body.commands > 0);
});

test('POST /api/tools/groups/leave recusa jid que não é grupo', async () => {
  const { cookie } = await login();
  const response = await postJson('/api/tools/groups/leave', { jid: '5511999999999@s.whatsapp.net' }, cookie);
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.ok, false);
});

test('/painel não repete ids (getElementById pega o primeiro)', async () => {
  const { cookie } = await login();
  const html = await (await get('/painel', cookie)).text();
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]);
  const duplicated = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
  assert.deepEqual(duplicated, [], 'ids duplicados quebram o painel (logs fora da caixa)');
});

test('painel e login carregam o tema salvo antes de pintar', async () => {
  const { cookie } = await login();
  const panel = await (await get('/painel', cookie)).text();
  assert.ok(panel.includes('id="theme-toggle"'), 'painel precisa do botão de tema');
  assert.ok(panel.includes("localStorage.getItem('wabot-theme')"), 'tema aplicado antes do CSS');
  assert.ok(panel.includes('panel.css?v=12'));

  const loginHtml = await (await get('/painel/login')).text();
  assert.ok(loginHtml.includes("localStorage.getItem('wabot-theme')"));
});

test('/api/messages devolve as últimas mensagens em ordem', async () => {
  const { cookie } = await login();
  const data = await (await get('/api/messages', cookie)).json();
  assert.equal(data.ok, true);
  assert.ok(Array.isArray(data.messages));
  assert.ok(data.messages.length <= 10);
});

test('painel mostra a janela de chat das últimas mensagens', async () => {
  const { cookie } = await login();
  const html = await (await get('/painel', cookie)).text();
  assert.ok(html.includes('id="mensagens"'));
  assert.ok(html.includes('id="chat-body"'));
  assert.ok(html.includes('Últimas mensagens'));
});
