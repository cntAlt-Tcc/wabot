import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

const seen = [];
let nextResponse = { status: 200, body: { ok: true }, headers: {} };

const server = http.createServer((request, response) => {
  let raw = '';
  request.on('data', chunk => { raw += chunk; });
  request.on('end', () => {
    seen.push({
      method: request.method,
      url: request.url,
      headers: request.headers,
      body: raw ? JSON.parse(raw) : null
    });
    const { status, body, headers } = nextResponse;
    response.writeHead(status, { 'content-type': 'application/json', ...headers });
    response.end(JSON.stringify(body));
  });
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
process.env.CONFIG_CUPULA_URL = `http://127.0.0.1:${server.address().port}`;

const cupula = await import('../src/utils/cupula.js');

test.after(() => new Promise(resolve => server.close(resolve)));

test.beforeEach(() => {
  seen.length = 0;
  nextResponse = { status: 200, body: { ok: true }, headers: {} };
  cupula.setCupulaKey('chave-de-teste');
});

test('envia a API Key no header X-API-Key e a Idempotency-Key', async () => {
  nextResponse = { status: 200, body: { room_id: '123', session_id: 'sess-1' }, headers: {} };
  await cupula.createRoom({ modo: 1, senha: '1234', autoStartMin: 5, name: 'By WaBot Team', idempotencyKey: 'abc' });

  const [request] = seen;
  assert.equal(request.method, 'POST');
  assert.equal(request.url, '/api/rooms');
  assert.equal(request.headers['x-api-key'], 'chave-de-teste');
  assert.equal(request.headers['idempotency-key'], 'abc');
  assert.deepEqual(request.body, { modo: 1, senha: '1234', auto_start_min: 5, name: 'By WaBot Team' });
});

test('traduz os erros da API e guarda o status', async () => {
  nextResponse = { status: 402, body: { error: 'sem créditos' }, headers: {} };
  await assert.rejects(
    () => cupula.createRoom({ modo: 1, senha: '1', autoStartMin: 30, idempotencyKey: 'x' }),
    error => error.status === 402 && /saldo insuficiente/.test(error.message)
  );
});

test('respeita o Retry-After do 429', async () => {
  nextResponse = { status: 429, body: {}, headers: { 'retry-after': '12' } };
  await assert.rejects(
    () => cupula.getRoomPlayers('sess-1'),
    error => error.status === 429 && error.retryAfter === 12
  );
});

test('sem chave configurada não faz requisição', async () => {
  cupula.setCupulaKey('');
  await assert.rejects(() => cupula.getAccount(), /API Key não configurada/);
  assert.equal(seen.length, 0);
});

test('mascara a chave em qualquer mensagem', () => {
  assert.equal(cupula.maskKey('abcdefghijkl'), 'abcd••••ijkl');
  assert.equal(cupula.maskKey(''), '(não configurada)');
  assert.equal(cupula.maskKey('abc'), 'ab••••');
});
