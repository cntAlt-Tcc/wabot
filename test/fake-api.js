import http from 'node:http';

export const TEST_TOKEN = 'vs_live_teste_1234567890';

function normalizePath(value) {
  return `/${decodeURIComponent(String(value || '')).replace(/^\/+/, '')}`;
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let raw = '';
    request.on('data', chunk => { raw += chunk; });
    request.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        resolve({});
      }
    });
    request.on('error', reject);
  });
}

/**
 * Emula a v$ync Data API (envelope `{success, data, error}`, `Bearer vs_live_...`)
 * para os testes rodarem sem tocar no host real.
 */
export async function startFakeApi({ token = TEST_TOKEN, delayMs = 0 } = {}) {
  const files = new Map();
  const folders = new Set(['/']);
  const state = {
    writes: 0,
    reads: 0,
    failures: 0,
    // 401 uma vez (token revogado/sessão expirada).
    expireNextRequest: false,
    failNextWrites: 0,
    // Escritas que devem estourar o tempo do cliente (não respondem).
    hangNextWrites: 0,
    hangMs: 2_000,
    // Limite de conteúdo por arquivo (0 = sem limite). Acima disso: 413.
    maxBytes: 0,
    // Formato do GET: 'content' ({path, content, size}) | 'raw' (string) | 'json' ({path, json}).
    contentShape: 'content',
    // GET devolve só metadados; o conteúdo sai por /storage/download.
    metadataOnly: false,
    // Leituras que devem estourar o tempo do cliente.
    hangNextReads: 0,
    // Próximas N requisições (qualquer rota) respondem 500.
    failNextRequests: 0,
    // PUT sempre 500 (servidor com update quebrado).
    failPut: false,
    // POST /storage/folders sempre 500, mesmo quando a pasta já existe.
    failFolderCreate: false,
    // Escritas simultâneas no servidor (para provar que o cliente serializa).
    concurrentWrites: 0,
    maxConcurrentWrites: 0,
    // GET devolve conteúdo que nunca bate com o gravado.
    bogusRead: false,
    // Aceita também POST /api/files (rota legada sem /storage).
    legacyRoutes: true,
    files,
    folders
  };

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const send = (status, payload) => {
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify({ timestamp: new Date().toISOString(), ...payload }));
    };
    const ok = data => send(200, { success: true, data, error: null });
    const fail = (status, code, message) => send(status, { success: false, data: null, error: { code, message } });

    if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));

    if (state.failNextRequests > 0) {
      state.failNextRequests -= 1;
      state.failures += 1;
      fail(500, 'internal_error', 'Erro interno do servidor.');
      return;
    }

    const auth = request.headers.authorization || '';
    if (state.expireNextRequest) {
      state.expireNextRequest = false;
      fail(401, 'invalid_api_token', 'Token revogado.');
      return;
    }
    if (!auth.startsWith('Bearer ') || auth.slice(7) !== token) {
      fail(401, 'invalid_api_token', 'Token de API inválido.');
      return;
    }

    const pathname = url.pathname.replace(/^\/api/, '');

    if (pathname === '/account/status' && request.method === 'GET') {
      ok({
        account: { id: 'usr_teste', username: 'teste', plan: 'free' },
        storage: { usedBytes: 1024, quotaBytes: 1073741824 },
        limits: { maxUploadBytes: 104857600, chunkSize: 47185920, maxTokensPerAccount: 10 }
      });
      return;
    }

    if (pathname === '/storage/folders' && request.method === 'POST') {
      const body = await readBody(request);
      if (state.failFolderCreate) {
        state.failures += 1;
        fail(500, 'internal_error', 'Erro interno do servidor.');
        return;
      }
      if (!body.path) {
        fail(400, 'missing_path', 'Caminho não informado.');
        return;
      }
      const path = normalizePath(body.path);
      if (folders.has(path)) {
        fail(409, 'already_exists', 'Pasta já existe.');
        return;
      }
      folders.add(path);
      send(201, { success: true, data: { path }, error: null });
      return;
    }

    if (pathname.startsWith('/storage/folders') && request.method === 'GET') {
      const folder = normalizePath(pathname.slice('/storage/folders'.length));
      const prefix = folder === '/' ? '/' : `${folder}/`;
      const items = [...files.keys()]
        .filter(path => path.startsWith(prefix))
        .map(path => ({ name: path.slice(prefix.length), type: 'file', path }));
      ok(items);
      return;
    }

    if (pathname.startsWith('/storage/download/') && request.method === 'GET') {
      const path = normalizePath(pathname.slice('/storage/download/'.length));
      if (!files.has(path)) {
        fail(404, 'not_found', 'Arquivo não encontrado.');
        return;
      }
      response.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(files.get(path));
      return;
    }

    if ((pathname === '/storage/files' || (state.legacyRoutes && pathname === '/files')) && request.method === 'POST') {
      const body = await readBody(request);
      state.concurrentWrites += 1;
      state.maxConcurrentWrites = Math.max(state.maxConcurrentWrites, state.concurrentWrites);
      await new Promise(resolve => setTimeout(resolve, 5));
      try {
      if (state.hangNextWrites > 0) {
        state.hangNextWrites -= 1;
        await new Promise(resolve => setTimeout(resolve, state.hangMs));
      }
      if (state.failNextWrites > 0) {
        state.failNextWrites -= 1;
        state.failures += 1;
        fail(500, 'internal_error', 'Falha simulada.');
        return;
      }
      if (!body.path) {
        fail(400, 'missing_path', 'Caminho não informado.');
        return;
      }
      const content = String(body.content ?? (body.json === undefined ? '' : JSON.stringify(body.json)));
      if (state.maxBytes > 0 && content.length > state.maxBytes) {
        fail(413, 'quota_exceeded', 'Cota esgotada.');
        return;
      }
      const path = normalizePath(body.path);
      if (files.has(path)) {
        fail(409, 'already_exists', 'Arquivo já existe.');
        return;
      }
      files.set(path, content);
      state.writes += 1;
      send(201, { success: true, data: { path, size: content.length }, error: null });
      } finally {
        state.concurrentWrites -= 1;
      }
      return;
    }

    const fileMatch = pathname.match(/^\/(?:storage\/)?files\/(.+)$/);
    if (fileMatch) {
      const path = normalizePath(fileMatch[1]);

      if (request.method === 'GET') {
        if (!files.has(path)) {
          fail(404, 'not_found', 'Arquivo não encontrado.');
          return;
        }
        if (state.hangNextReads > 0) {
          state.hangNextReads -= 1;
          await new Promise(resolve => setTimeout(resolve, state.hangMs));
        }
        state.reads += 1;
        const content = state.bogusRead ? 'conteudo antigo' : files.get(path);
        const meta = { path, name: path.split('/').pop(), size: content.length };
        if (state.metadataOnly) {
          ok(meta);
          return;
        }
        if (state.contentShape === 'raw') {
          ok(content);
          return;
        }
        if (state.contentShape === 'json') {
          ok({ ...meta, json: JSON.parse(content) });
          return;
        }
        ok({ ...meta, content });
        return;
      }

      if (request.method === 'PUT') {
        const body = await readBody(request);
        state.concurrentWrites += 1;
        state.maxConcurrentWrites = Math.max(state.maxConcurrentWrites, state.concurrentWrites);
        await new Promise(resolve => setTimeout(resolve, 5));
        try {
        if (state.failPut) {
          state.failures += 1;
          fail(500, 'internal_error', 'Erro interno do servidor.');
          return;
        }
        if (state.hangNextWrites > 0) {
          state.hangNextWrites -= 1;
          await new Promise(resolve => setTimeout(resolve, state.hangMs));
        }
        if (!files.has(path)) {
          fail(404, 'not_found', 'Arquivo não encontrado.');
          return;
        }
        if (state.failNextWrites > 0) {
          state.failNextWrites -= 1;
          state.failures += 1;
          fail(500, 'internal_error', 'Falha simulada.');
          return;
        }
        const content = String(body.content ?? '');
        if (state.maxBytes > 0 && content.length > state.maxBytes) {
          fail(413, 'quota_exceeded', 'Cota esgotada.');
          return;
        }
        files.set(path, content);
        state.writes += 1;
        ok({ path, size: content.length });
        } finally {
          state.concurrentWrites -= 1;
        }
        return;
      }

      if (request.method === 'DELETE') {
        if (!files.delete(path)) {
          fail(404, 'not_found', 'Arquivo não encontrado.');
          return;
        }
        ok({ path, deleted: true });
        return;
      }
    }

    fail(404, 'not_found', 'Rota desconhecida.');
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}`,
    token,
    state,
    files,
    folders,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

export default startFakeApi;
