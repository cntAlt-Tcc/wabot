import http from 'node:http';
import crypto from 'node:crypto';

function makeToken() {
  const payload = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url');
  return `${payload}.assinatura`;
}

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
 * Emula os endpoints da API apifile usados pelo bot, para os testes rodarem
 * sem tocar no host real.
 */
export async function startFakeApi({ username = 'teste', password = 'senha-teste', delayMs = 0 } = {}) {
  const files = new Map();
  const folders = new Set(['/']);
  const state = {
    logins: 0,
    writes: 0,
    expireNextRequest: false,
    // Simula hosts que só entendem uma das formas de URL do arquivo.
    rejectForm: null,
    // Simula um host que grava a chave exatamente como recebeu (sem normalizar
    // a barra inicial) — era o caso que gerava 404 em toda gravação.
    rawPaths: false,
    // Simula um host que não aceita criar/usar subpastas.
    noFolders: false,
    // Limite de conteúdo por arquivo (0 = sem limite). Acima disso: 413.
    maxBytes: 0,
    // Host que usa o path da URL literalmente (sem decodificar %2F): só a URL
    // com barra dupla alcança um arquivo criado como "/wabot/x".
    strictPaths: false,
    // GET devolve {content} dentro do envelope, como a apifile faz.
    wrapRead: true,
    // GET devolve só metadados; o conteúdo sai por /api/download.
    metadataOnly: false,
    // GET devolve um conteúdo que nunca bate com o gravado.
    bogusRead: false,
    reads: 0,
    failures: 0,
    files,
    folders,
    failNextWrites: 0,
    // Escritas que devem estourar o tempo do cliente (não respondem).
    hangNextWrites: 0,
    hangMs: 2_000
  };

  const server = http.createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    const send = (status, payload) => {
      const body = JSON.stringify(payload);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(body);
    };
    const sendText = (status, text) => {
      response.writeHead(status, { 'content-type': 'text/plain; charset=utf-8' });
      response.end(text);
    };

    if (delayMs) await new Promise(resolve => setTimeout(resolve, delayMs));

    if (url.pathname === '/api/auth/login' && request.method === 'POST') {
      const body = await readBody(request);
      state.logins += 1;
      if (body.username === username && body.password === password) {
        send(200, { success: true, data: { token: makeToken() } });
      } else {
        send(401, { success: false, error: 'credenciais inválidas' });
      }
      return;
    }

    const auth = request.headers.authorization || '';
    if (state.expireNextRequest) {
      state.expireNextRequest = false;
      send(401, { success: false, error: 'token expirado' });
      return;
    }
    if (!auth.startsWith('Bearer ') || !auth.slice(7).includes('.')) {
      send(401, { success: false, error: 'não autorizado' });
      return;
    }

    if (url.pathname === '/api/folders/' && request.method === 'POST') {
      if (state.noFolders) {
        send(404, { success: false, error: 'pastas desabilitadas' });
        return;
      }
      const body = await readBody(request);
      const path = state.rawPaths || state.strictPaths ? body.path : normalizePath(body.path);
      if (folders.has(path)) {
        send(400, { success: false, error: 'caminho já existe' });
        return;
      }
      folders.add(path);
      send(201, { success: true, data: { path } });
      return;
    }

    if (url.pathname.startsWith('/api/download/') && request.method === 'GET') {
      const rawDownload = url.pathname.slice('/api/download/'.length);
      const path = state.strictPaths
        ? rawDownload
        : state.rawPaths ? decodeURIComponent(rawDownload) : normalizePath(rawDownload);
      if (!files.has(path)) {
        send(404, { success: false, error: 'arquivo não encontrado' });
        return;
      }
      sendText(200, files.get(path));
      return;
    }

    if (url.pathname.startsWith('/api/folders/') && request.method === 'GET') {
      const rawFolder = decodeURIComponent(url.pathname.slice('/api/folders/'.length));
      const folder = (state.rawPaths ? rawFolder : normalizePath(rawFolder)).replace(/^\//, '');
      const prefix = `/${folder}/`;
      const items = [...files.keys()].filter(path => path.startsWith(prefix)).map(path => ({ name: path.slice(prefix.length), type: 'file' }));
      send(200, { success: true, data: items });
      return;
    }

    if (url.pathname === '/api/files/' && request.method === 'POST') {
      const body = await readBody(request);
      if (state.hangNextWrites > 0) {
        state.hangNextWrites -= 1;
        await new Promise(resolve => setTimeout(resolve, state.hangMs));
      }
      if (state.maxBytes > 0 && body.content.length > state.maxBytes) {
        send(413, { success: false, error: 'conteúdo muito grande' });
        return;
      }
      if (state.failNextWrites > 0) {
        state.failNextWrites -= 1;
        state.failures += 1;
        send(500, { success: false, error: 'falha simulada' });
        return;
      }
      const path = state.rawPaths || state.strictPaths ? body.path : normalizePath(body.path);
      if (state.noFolders && path.split('/').filter(Boolean).length > 2) {
        send(404, { success: false, error: 'subpastas desabilitadas' });
        return;
      }
      if (files.has(path)) {
        send(400, { success: false, error: 'arquivo já existe' });
        return;
      }
      files.set(path, body.content);
      state.writes += 1;
      send(201, { success: true, data: { path } });
      return;
    }

    if (url.pathname.startsWith('/api/files/')) {
      const raw = url.pathname.slice('/api/files/'.length);
      const isEncodedForm = /%2f/i.test(raw);
      if ((state.rejectForm === 'plain' && !isEncodedForm) || (state.rejectForm === 'encoded' && isEncodedForm)) {
        send(404, { success: false, error: 'arquivo não encontrado' });
        return;
      }
      const path = state.strictPaths
        ? raw
        : state.rawPaths ? decodeURIComponent(raw) : normalizePath(raw);
      if (state.noFolders && path.split('/').filter(Boolean).length > 2) {
        send(404, { success: false, error: 'subpastas desabilitadas' });
        return;
      }

      if (request.method === 'GET') {
        if (!files.has(path)) {
          send(404, { success: false, error: 'arquivo não encontrado' });
          return;
        }
        state.reads += 1;
        const content = files.get(path);
        const meta = { name: path.split('/').pop(), size: content.length, chunks: ['BQACAgEAAxkD'] };
        if (state.metadataOnly) {
          send(200, { success: true, data: meta });
          return;
        }
        const payload = state.wrapRead ? { ...meta, content } : content;
        if (state.bogusRead) payload.content = 'conteudo antigo';
        send(200, { success: true, data: payload });
        return;
      }

      if (request.method === 'PUT') {
        const body = await readBody(request);
        if (state.hangNextWrites > 0) {
          state.hangNextWrites -= 1;
          await new Promise(resolve => setTimeout(resolve, state.hangMs));
        }
        if (!files.has(path)) {
          send(404, { success: false, error: 'arquivo não encontrado' });
          return;
        }
        if (state.maxBytes > 0 && body.content.length > state.maxBytes) {
          send(413, { success: false, error: 'conteúdo muito grande' });
          return;
        }
        if (state.failNextWrites > 0) {
          state.failNextWrites -= 1;
          state.failures += 1;
          send(500, { success: false, error: 'falha simulada' });
          return;
        }
        files.set(path, body.content);
        state.writes += 1;
        send(200, { success: true, data: { path } });
        return;
      }

      if (request.method === 'DELETE') {
        if (!files.delete(path)) {
          send(404, { success: false, error: 'arquivo não encontrado' });
          return;
        }
        send(200, { success: true });
        return;
      }
    }

    send(404, { success: false, error: 'rota desconhecida' });
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();

  return {
    url: `http://127.0.0.1:${port}`,
    state,
    files,
    folders,
    close: () => new Promise(resolve => server.close(resolve))
  };
}

export { makeToken };
export default startFakeApi;
