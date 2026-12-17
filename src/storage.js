import config from './config.js';

/**
 * Cliente da v$ync Data API (https://vsync-datacenter.onrender.com/api/data/docs).
 *
 * Contrato diferente da antiga apifile: não existe login — a credencial é um
 * token `vs_live_...` enviado em `Authorization: Bearer`, e toda resposta vem no
 * envelope `{ success, data, error }`. O resto do bot continua falando
 * `readFile`/`writeFile`/`readJsonDocument`, então nada acima disto mudou.
 */

const API_URL = apiBase(config.storage.apiUrl);
export const ROOT = config.storage.root;
// Host externo: sem teto de tempo uma resposta que nunca chega travaria o boot.
const REQUEST_TIMEOUT_MS = config.storage.timeoutMs;
const DEFAULT_MAX_BYTES = 100 * 1024 * 1024;
const RETRY_DELAY_MS = 250;

const storageStatus = {
  lastWriteAt: 0,
  lastError: null,
  lastFolderError: null,
  writes: 0,
  reads: 0,
  urlForm: 'v$ync Data API',
  layout: 'pastas',
  maxBytes: null,
  limitError: null,
  verifyError: null
};

const ensuredFolders = new Set();
let maxBytes = 0;
let limitPromise;

function apiBase(value) {
  const base = String(value || '').replace(/\/+$/, '');
  return /\/api$/.test(base) ? base : `${base}/api`;
}

function isTimeout(error) {
  return error?.name === 'TimeoutError' || error?.name === 'AbortError';
}

function wait(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function token() {
  return String(config.storage.token || '').trim();
}

function storageError(status, method, path, payload) {
  const code = payload?.error?.code;
  const message = payload?.error?.message;
  const detail = code ? `: ${code}${message ? ` (${message})` : ''}` : message ? `: ${message}` : '';
  const error = new Error(`Erro no armazenamento (${status}) em ${method} ${path}${detail}`);
  error.status = status;
  error.code = code || null;
  return error;
}

/** Toda chamada passa por aqui: token, timeout, envelope e retry valem para tudo. */
async function request(path, { method = 'GET', body, retry = true } = {}) {
  const authToken = token();
  if (!authToken) {
    throw new Error('Token da API de armazenamento não configurado. Defina CONFIG_STORAGE_TOKEN.');
  }

  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      headers: {
        accept: 'application/json',
        authorization: `Bearer ${authToken}`,
        ...(body === undefined ? {} : { 'content-type': 'application/json' })
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    // GET/PUT/DELETE são idempotentes e o host hiberna: uma repetição costuma
    // passar. Sem isso uma gravação que estourou o tempo derrubava a trava da
    // instância e as credenciais da sessão.
    // POST entra na lista porque um POST que chegou e estourou o tempo volta como
    // 409 `already_exists`, que o writeFile já trata trocando para PUT.
    if (retry && ['GET', 'PUT', 'DELETE', 'POST'].includes(method)) {
      await wait(RETRY_DELAY_MS);
      return request(path, { method, body, retry: false });
    }
    const motivo = isTimeout(error) ? `tempo esgotado (${REQUEST_TIMEOUT_MS}ms)` : error.message;
    throw new Error(`Falha ao falar com o armazenamento: ${motivo}`);
  }

  const payload = await response.json().catch(() => null);
  if (response.status === 401) {
    const error = storageError(401, method, path, payload);
    error.message += ' — confira CONFIG_STORAGE_TOKEN';
    throw error;
  }
  if (!response.ok || payload?.success === false) {
    throw storageError(response.status, method, path, payload);
  }
  return payload?.data ?? null;
}

/** Caminho absoluto dentro da conta: `/wabot/settings.json`. */
function storagePath(name = '') {
  const clean = String(name).replace(/^\/+/, '');
  return clean ? `${ROOT}/${clean}` : ROOT;
}

/** Só os segmentos são codificados; as barras do caminho continuam barras. */
function encodePath(path) {
  return String(path).split('/').map(segment => encodeURIComponent(segment)).join('/');
}

function fileUrl(path) {
  return `/storage/files${encodePath(path)}`;
}

/**
 * A API devolve `{path, content, size}`; aceita também string crua e `json`
 * (objeto) para não depender do formato exato de cada versão.
 */
function contentOf(value, depth = 0) {
  if (typeof value === 'string') return value;
  if (value === undefined || value === null || typeof value !== 'object' || depth > 3) return null;

  if (typeof value.content === 'string') return value.content;
  if (typeof value.data === 'string') return value.data;
  if (value.json && typeof value.json === 'object') return JSON.stringify(value.json);

  for (const field of ['content', 'text', 'body', 'data', 'json']) {
    const nested = contentOf(value[field], depth + 1);
    if (nested !== null) return nested;
  }
  return null;
}

function isNotFound(error) {
  return error?.status === 404;
}

async function ensureFolder(path) {
  if (ensuredFolders.has(path)) return;
  try {
    await request('/storage/folders', { method: 'POST', body: { path } });
  } catch (error) {
    // Já existe (409) ou caminho recusado (400): a escrita do arquivo decide.
    if (error.status !== 409 && error.status !== 400) {
      storageStatus.lastFolderError = error.message;
      return;
    }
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

/** Alguns hosts devolvem só metadados no GET: o conteúdo sai pelo download cru. */
async function downloadText(path) {
  const response = await fetch(`${API_URL}/storage/download${encodePath(path)}`, {
    headers: { accept: '*/*', authorization: `Bearer ${token()}` },
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
  }).catch(error => {
    const motivo = isTimeout(error) ? `tempo esgotado (${REQUEST_TIMEOUT_MS}ms)` : error.message;
    throw new Error(`Falha ao falar com o armazenamento: ${motivo}`);
  });
  if (!response.ok) throw storageError(response.status, 'GET', `/storage/download${encodePath(path)}`, null);
  return response.text();
}

async function readFile(name) {
  const path = storagePath(name);
  try {
    const data = await request(fileUrl(path));
    storageStatus.reads += 1;
    const content = contentOf(data);
    if (content !== null) return content;
    return await downloadText(path);
  } catch (error) {
    // 404 aqui é o caso normal de documento que ainda não existe.
    if (!isNotFound(error)) storageStatus.lastError = error.message;
    throw error;
  }
}

/**
 * PUT atualiza; 404 significa que o arquivo ainda não existe, então cria com
 * POST (e se o POST disser que já existe, volta para o PUT).
 */
async function writeFile(name, content) {
  const path = storagePath(name);
  const text = typeof content === 'string' ? content : String(content);

  try {
    try {
      await request(fileUrl(path), { method: 'PUT', body: { content: text } });
    } catch (error) {
      if (!isNotFound(error)) throw error;
      await ensureFolderTree(path.slice(0, path.lastIndexOf('/')));
      try {
        await request('/storage/files', { method: 'POST', body: { path, content: text } });
      } catch (createError) {
        if (createError.status !== 409) throw createError;
        await request(fileUrl(path), { method: 'PUT', body: { content: text } });
      }
    }

    storageStatus.lastWriteAt = Date.now();
    storageStatus.lastError = null;
    storageStatus.writes += 1;
    return { path };
  } catch (error) {
    storageStatus.lastError = error.message;
    throw new Error(`Falha ao gravar ${path}: ${error.message}`);
  }
}

async function deleteFile(name) {
  const path = storagePath(name);
  try {
    await request(fileUrl(path), { method: 'DELETE' });
    return { path, deleted: true };
  } catch (error) {
    if (isNotFound(error)) return null;
    throw error;
  }
}

async function listFolder(name = '') {
  const path = storagePath(name);
  try {
    return (await request(`/storage/folders${encodePath(path)}`)) ?? [];
  } catch (error) {
    if (isNotFound(error)) return [];
    throw error;
  }
}

/** O limite de upload vem do plano da conta (`/account/status`), não é medido. */
async function detectLimit() {
  if (maxBytes) return maxBytes;
  if (limitPromise) return limitPromise;

  limitPromise = (async () => {
    try {
      const status = await request('/account/status');
      const value = Number(
        status?.limits?.maxUploadBytes
        || status?.limits?.maxUploadSize
        || status?.storage?.quotaBytes
        || status?.account?.quotaBytes
      );
      if (Number.isFinite(value) && value > 0) {
        maxBytes = value;
        storageStatus.maxBytes = value;
        storageStatus.limitError = null;
        return value;
      }
    } catch (error) {
      storageStatus.limitError = error.message;
    }
    maxBytes = DEFAULT_MAX_BYTES;
    storageStatus.maxBytes = maxBytes;
    return maxBytes;
  })().finally(() => {
    limitPromise = undefined;
  });

  return limitPromise;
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
    if (isNotFound(error) || error.message.includes('(404)')) return fallback;
    throw error;
  }
}

async function writeJsonDocument(name, document) {
  return writeFile(name, JSON.stringify(document, null, 2));
}

export {
  storageStatus,
  detectLimit,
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
  detectLimit,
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
