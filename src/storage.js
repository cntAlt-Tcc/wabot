import config from './config.js';

const API_URL = config.storage.apiUrl;
export const ROOT = config.storage.root;
const TOKEN_REFRESH_MARGIN_SECONDS = 60;
// A API é um host externo (Netlify + Telegram): sem teto de tempo uma resposta
// que nunca chega travaria o boot e o bot nunca conectaria no WhatsApp.
const REQUEST_TIMEOUT_MS = config.storage.timeoutMs;
const MAX_LOGIN_ATTEMPTS = 2;
const LOGIN_RETRY_DELAY_MS = 400;

const storageStatus = { lastWriteAt: 0, lastError: null, writes: 0, reads: 0 };

let token;
let tokenExpiresAt = 0;
let loginPromise;
const ensuredFolders = new Set();

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function decodeTokenExpiration(jwt) {
  try {
    const payload = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString('utf8'));
    return Number(payload.exp) || 0;
  } catch {
    return 0;
  }
}

function isTimeout(error) {
  return error?.name === 'TimeoutError' || error?.name === 'AbortError';
}

async function loginOnce() {
  let response;
  try {
    response = await fetch(`${API_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: '*/*' },
      body: JSON.stringify({
        username: config.storage.username,
        password: config.storage.password
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    const motivo = isTimeout(error) ? `tempo esgotado (${REQUEST_TIMEOUT_MS}ms)` : error.message;
    throw new Error(`Falha ao falar com o armazenamento (login): ${motivo}`);
  }

  const body = await response.json().catch(() => ({}));
  if (!response.ok || !body.data?.token) {
    throw new Error(`Falha no login do armazenamento (${response.status})`);
  }

  token = body.data.token;
  tokenExpiresAt = decodeTokenExpiration(token);
  return token;
}

/** Só vale repetir em falha de rede/tempo: credencial errada não muda. */
function canRetryLogin(error) {
  return /tempo esgotado|fetch failed|network|ECONN|socket|EAI_AGAIN/i.test(error.message);
}

/**
 * Login compartilhado (single-flight): no boot dezenas de leituras concorrem.
 * Sem isso cada uma abre o próprio POST e, num host frio, todas estouram juntas.
 */
function login() {
  if (!loginPromise) {
    loginPromise = (async () => {
      let lastError;
      for (let attempt = 0; attempt < MAX_LOGIN_ATTEMPTS; attempt += 1) {
        try {
          return await loginOnce();
        } catch (error) {
          lastError = error;
          if (!canRetryLogin(error) || attempt === MAX_LOGIN_ATTEMPTS - 1) throw error;
          await wait(LOGIN_RETRY_DELAY_MS);
        }
      }
      throw lastError;
    })().finally(() => {
      loginPromise = undefined;
    });
  }
  return loginPromise;
}

async function getToken() {
  const now = Math.floor(Date.now() / 1000);
  if (!token || !tokenExpiresAt || tokenExpiresAt - now <= TOKEN_REFRESH_MARGIN_SECONDS) {
    await login();
  }
  return token;
}

/** Toda chamada passa por aqui, então o timeout e o 401-retry valem para tudo. */
async function request(path, options = {}, retry = true) {
  const authToken = await getToken();
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        accept: '*/*',
        ...(options.body ? { 'content-type': 'application/json' } : {}),
        ...(options.headers || {}),
        authorization: `Bearer ${authToken}`
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    // GETs são idempotentes e o host hiberna: uma repetição costuma passar.
    const retriable = retry && (!options.method || options.method === 'GET');
    if (retriable) return request(path, options, false);
    const motivo = isTimeout(error) ? `tempo esgotado (${REQUEST_TIMEOUT_MS}ms)` : error.message;
    throw new Error(`Falha ao falar com o armazenamento: ${motivo}`);
  }

  if (response.status === 401 && retry) {
    token = undefined;
    tokenExpiresAt = 0;
    return request(path, options, false);
  }

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Erro no armazenamento (${response.status})`);
  }
  return body?.data ?? body;
}

function resolvePath(name) {
  if (name.startsWith('/')) return name;
  return `${ROOT}/${name}`;
}

const MISSING = Symbol('missing');

/**
 * A doc da API mostra `documentos/notas.txt` (barras reais) em GET/PUT/DELETE,
 * mas não é explícita sobre como o path chega ao handler. Tentamos as duas
 * formas conhecidas para não depender de como o host decodifica a URL.
 */
function fileUrlForms(path) {
  const relative = String(path).replace(/^\/+/, '');
  return [
    `/api/files/${encodeURI(relative)}`,
    `/api/files/${encodeURIComponent(`/${relative}`)}`
  ];
}

async function fileOperation({ method, path, body, missingIsOk = false }) {
  const [primary, alternate] = fileUrlForms(path);
  const options = body === undefined ? { method } : { method, body: JSON.stringify(body) };

  try {
    return await request(primary, options);
  } catch (error) {
    if (!isNotFound(error)) throw error;
    try {
      return await request(alternate, options);
    } catch (second) {
      if (missingIsOk && isNotFound(second)) return MISSING;
      throw second;
    }
  }
}

function isNotFound(error) {
  return error.message.includes('(404)') || error.message.includes('(405)');
}

async function ensureFolder(path) {
  if (ensuredFolders.has(path)) return;
  try {
    await request('/api/folders/', {
      method: 'POST',
      body: JSON.stringify({ path })
    });
  } catch (error) {
    if (!error.message.includes('(400)') && !error.message.includes('(409)')) throw error;
  }
  ensuredFolders.add(path);
}

/** Cria a cadeia inteira (/wabot, /wabot/auth, /wabot/auth/keys). */
async function ensureFolderTree(path) {
  const parts = String(path).replace(/^\/+/, '').split('/').filter(Boolean);
  let current = '';
  for (const part of parts) {
    current += `/${part}`;
    await ensureFolder(current);
  }
}

async function ensureRootFolder() {
  await ensureFolderTree(ROOT);
}

async function readFile(name) {
  try {
    const data = await fileOperation({ method: 'GET', path: resolvePath(name), missingIsOk: true });
    if (data === MISSING) throw new Error('Erro no armazenamento (404)');
    storageStatus.reads += 1;
    return data;
  } catch (error) {
    // 404 aqui é o caso normal de documento que ainda não existe.
    if (!error.message.includes('(404)')) storageStatus.lastError = error.message;
    throw error;
  }
}

async function writeFile(name, content) {
  const path = resolvePath(name);
  const parent = path.slice(0, path.lastIndexOf('/'));
  if (parent) await ensureFolderTree(parent);
  try {
    let result = await fileOperation({ method: 'PUT', path, body: { content }, missingIsOk: true });
    if (result === MISSING) {
      try {
        result = await request('/api/files/', {
          method: 'POST',
          body: JSON.stringify({ path, content })
        });
      } catch (error) {
        // 400 = o arquivo existe mas o PUT não achou: vale uma nova tentativa.
        if (!error.message.includes('(400)')) throw error;
        result = await fileOperation({ method: 'PUT', path, body: { content } });
      }
    }
    storageStatus.lastWriteAt = Date.now();
    storageStatus.lastError = null;
    storageStatus.writes += 1;
    return result;
  } catch (error) {
    storageStatus.lastError = error.message;
    throw error;
  }
}

async function deleteFile(name) {
  const result = await fileOperation({ method: 'DELETE', path: resolvePath(name), missingIsOk: true });
  return result === MISSING ? null : result;
}

async function listFolder(name = '') {
  const target = resolvePath(name).replace(/^\//, '');
  try {
    return await request(`/api/folders/${encodeURIComponent(target)}`);
  } catch (error) {
    if (error.message.includes('(404)')) return [];
    throw error;
  }
}

function parseJsonContent(value, fallback) {
  if (value === undefined || value === null || value === '') return fallback;
  if (typeof value === 'string') {
    try {
      return JSON.parse(value);
    } catch {
      return fallback;
    }
  }
  if (typeof value === 'object') {
    if (typeof value.content === 'string') return parseJsonContent(value.content, fallback);
    if (typeof value.data === 'string') return parseJsonContent(value.data, fallback);
    return value;
  }
  return fallback;
}

async function readJsonDocument(name, fallback = {}) {
  try {
    return parseJsonContent(await readFile(name), fallback);
  } catch (error) {
    if (error.message.includes('(404)')) return fallback;
    throw error;
  }
}

async function writeJsonDocument(name, document) {
  return writeFile(name, JSON.stringify(document, null, 2));
}

export {
  storageStatus,
  ensureFolder,
  ensureFolderTree,
  ensureRootFolder,
  readFile,
  writeFile,
  deleteFile,
  listFolder,
  readJsonDocument,
  writeJsonDocument,
  parseJsonContent,
  API_URL,
  REQUEST_TIMEOUT_MS
};

export default {
  storageStatus,
  ensureFolder,
  ensureFolderTree,
  ensureRootFolder,
  readFile,
  writeFile,
  deleteFile,
  listFolder,
  readJsonDocument,
  writeJsonDocument,
  parseJsonContent
};
