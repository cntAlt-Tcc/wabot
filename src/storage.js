import config from './config.js';

const API_URL = config.storage.apiUrl;
export const ROOT = config.storage.root;
const TOKEN_REFRESH_MARGIN_SECONDS = 60;
// A API é um host externo (Netlify + Telegram): sem teto de tempo uma resposta
// que nunca chega travaria o boot e o bot nunca conectaria no WhatsApp.
const REQUEST_TIMEOUT_MS = config.storage.timeoutMs;
const MAX_LOGIN_ATTEMPTS = 2;
const LOGIN_RETRY_DELAY_MS = 400;

const storageStatus = {
  lastWriteAt: 0,
  lastError: null,
  lastFolderError: null,
  writes: 0,
  reads: 0,
  urlForm: null,
  layout: 'pastas',
  maxBytes: null,
  limitError: null,
  verifyError: null
};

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
    // GET/PUT/DELETE são idempotentes e o host hiberna: uma repetição costuma
    // passar. Sem isso uma gravação que estourou o tempo derrubava a trava da
    // instância e as credenciais da sessão.
    const method = (options.method || 'GET').toUpperCase();
    const retriable = retry && ['GET', 'PUT', 'DELETE'].includes(method);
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
    const method = options.method || 'GET';
    const detail = body?.error ? `: ${body.error}` : '';
    throw new Error(`Erro no armazenamento (${response.status}) em ${method} ${path}${detail}`);
  }
  return body?.data ?? body;
}

const TEXT_FIELDS = ['content', 'text', 'body', 'data'];

/**
 * A API responde `{content}` (é o que o bot do Discord, que já roda em
 * produção com esta API, espera). Aceita também `{data}` e envelopes
 * aninhados.
 */
function contentOf(value, depth = 0) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object' || depth > 3) return null;

  if (typeof value.content === 'string') return value.content;
  if (typeof value.data === 'string') return value.data;

  for (const field of TEXT_FIELDS) {
    const nested = contentOf(value[field], depth + 1);
    if (nested !== null) return nested;
  }

  return null;
}

/** GET binário: /api/download devolve o arquivo cru, não JSON. */
async function requestText(path, retry = true) {
  const authToken = await getToken();
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      headers: { accept: '*/*', authorization: `Bearer ${authToken}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    });
  } catch (error) {
    if (retry) return requestText(path, false);
    const motivo = isTimeout(error) ? `tempo esgotado (${REQUEST_TIMEOUT_MS}ms)` : error.message;
    throw new Error(`Falha ao falar com o armazenamento: ${motivo}`);
  }

  if (response.status === 401 && retry) {
    token = undefined;
    tokenExpiresAt = 0;
    return requestText(path, false);
  }
  if (!response.ok) {
    throw new Error(`Erro no armazenamento (${response.status}) em GET ${path}`);
  }

  const text = await response.text();
  try {
    return contentOf(JSON.parse(text)) ?? text;
  } catch {
    return text;
  }
}

function resolvePath(name) {
  if (name.startsWith('/')) return name;
  return `${ROOT}/${name}`;
}

const MISSING = Symbol('missing');
const FILE_ROUTES = ['/api/files/', '/api/files'];
const FOLDER_ROUTES = ['/api/folders/', '/api/folders'];

/**
 * A API cria o arquivo com o `path` do body (`/wabot/x`) mas o GET/PUT usa o
 * path da URL. Se o handler não normaliza as duas formas, o arquivo existe e
 * mesmo assim não é encontrado — foi o 404 que apareceu em produção. Por isso
 * tentamos três formas de URL e, depois de criar, verificamos qual delas lê o
 * conteúdo de volta.
 */
const FORM_LABELS = [
  'absoluta na URL (/api/files//wabot/...)',
  'codificada (%2Fwabot%2F...)',
  'relativa (wabot/...)'
];

let preferredForm = 0;
// Forma do body que a API aceitou ao criar (0 = com barra, 1 = sem barra).
let preferredBody = 0;
// Host que não aceita subpastas: tudo vai para a raiz com nome achatado.
let flatLayout = false;

function absolutePath(path) {
  return String(path).startsWith('/') ? String(path) : `/${path}`;
}

function relativePath(path) {
  return absolutePath(path).replace(/^\/+/, '');
}

function fileUrlForms(path) {
  const absolute = absolutePath(path);
  return [
    // /api/files//wabot/x — mantém a barra inicial no parâmetro
    `/api/files/${encodeURI(absolute)}`,
    `/api/files/${encodeURIComponent(absolute)}`,
    `/api/files/${encodeURI(relativePath(path))}`
  ];
}

function orderedForms(path) {
  const forms = fileUrlForms(path);
  return [forms[preferredForm], ...forms.filter((_, index) => index !== preferredForm)];
}

function rememberForm(url, path) {
  const index = fileUrlForms(path).indexOf(url);
  if (index >= 0) {
    preferredForm = index;
    storageStatus.urlForm = FORM_LABELS[index];
  }
}

function isNotFound(error) {
  return error.message.includes('(404)') || error.message.includes('(405)');
}

function flatName(name) {
  return String(name).replace(/[\/\\]+/g, '_');
}

function storagePath(name) {
  return flatLayout ? `${ROOT}/${flatName(name)}` : resolvePath(name);
}

async function fileOperation({ method, path, body, missingIsOk = false }) {
  const forms = orderedForms(path);
  const options = body === undefined ? { method } : { method, body: JSON.stringify(body) };
  let lastError;

  for (const url of forms) {
    try {
      const result = await request(url, options);
      rememberForm(url, path);
      return result;
    } catch (error) {
      lastError = error;
      if (!isNotFound(error)) throw error;
    }
  }

  if (missingIsOk) return MISSING;
  throw lastError;
}

/** Lê o arquivo de volta em cada forma de URL e devolve a que funcionou. */
async function findReadableForm(path, content) {
  const forms = fileUrlForms(path);
  for (let index = 0; index < forms.length; index += 1) {
    try {
      const value = await request(forms[index]);
      if ((await textOf(path, value)) === String(content)) return index;
    } catch {
      // forma errada ou conteúdo antigo: tenta a próxima
    }
  }
  return -1;
}

async function postCreate(bodyPath, content) {
  let lastError;
  for (const route of FILE_ROUTES) {
    try {
      return await request(route, { method: 'POST', body: JSON.stringify({ path: bodyPath, content }) });
    } catch (error) {
      lastError = error;
      if (!isNotFound(error)) throw error;
    }
  }
  throw lastError;
}

/**
 * Cria o arquivo e confirma que ele pode ser lido de volta. Se nenhuma URL
 * alcançar o que foi gravado, tenta criar com o outro formato de path.
 */
async function createAndVerify(path, content) {
  const bodies = [absolutePath(path), relativePath(path)];
  const order = preferredBody === 0 ? bodies : [bodies[1], bodies[0]];
  let lastError;
  let created = false;

  for (let index = 0; index < order.length; index += 1) {
    const bodyPath = order[index];
    try {
      await postCreate(bodyPath, content);
      created = true;
    } catch (error) {
      lastError = error;
      // 400 = já existe nesse formato; ainda vale tentar ler.
      if (error.message.includes('(400)')) created = true;
      else if (!isNotFound(error)) throw error;
    }

    const form = await findReadableForm(path, content);
    if (form >= 0) {
      preferredForm = form;
      preferredBody = bodyPath === absolutePath(path) ? 0 : 1;
      storageStatus.urlForm = FORM_LABELS[form];
      storageStatus.verifyError = null;
      return;
    }
  }

  // Nada foi criado (ex.: host sem subpastas): mantém o 404 para o fallback
  // de layout plano agir.
  if (!created) throw lastError;

  // O arquivo existe; a conferência falhou. Não perdemos a gravação por isso:
  // registra o aviso e segue (o painel mostra o que a API devolveu).
  storageStatus.verifyError = `gravado em ${path}, mas a leitura devolveu outro conteúdo`;
}

async function ensureFolder(path) {
  if (ensuredFolders.has(path)) return;
  let lastError;

  const bodies = [absolutePath(path), relativePath(path)];
  const order = preferredBody === 0 ? bodies : [bodies[1], bodies[0]];

  for (const route of FOLDER_ROUTES) {
    for (const bodyPath of order) {
      try {
        await request(route, { method: 'POST', body: JSON.stringify({ path: bodyPath }) });
        ensuredFolders.add(path);
        return;
      } catch (error) {
        lastError = error;
        if (error.message.includes('(400)') || error.message.includes('(409)')) {
          ensuredFolders.add(path);
          return;
        }
        if (!isNotFound(error)) {
          storageStatus.lastFolderError = error.message;
          return;
        }
      }
    }
  }
  // Nenhuma combinação criou a pasta. Não bloqueia a escrita: o arquivo pode
  // ser aceito mesmo assim, e se não for o writeFile cai para o layout plano.
  storageStatus.lastFolderError = lastError?.message || 'pasta não criada';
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

async function readRaw(name) {
  try {
    const path = storagePath(name);
    const data = await fileOperation({ method: 'GET', path, missingIsOk: true });
    if (data !== MISSING) {
      storageStatus.reads += 1;
      return await textOf(path, data);
    }

    if (!flatLayout) {
      const flatPath = `${ROOT}/${flatName(name)}`;
      const flat = await fileOperation({ method: 'GET', path: flatPath, missingIsOk: true });
      if (flat !== MISSING) {
        flatLayout = true;
        storageStatus.layout = 'plano';
        storageStatus.reads += 1;
        return await textOf(flatPath, flat);
      }
    }

    throw new Error('Erro no armazenamento (404)');
  } catch (error) {
    // 404 aqui é o caso normal de documento que ainda não existe.
    if (!error.message.includes('(404)')) storageStatus.lastError = error.message;
    throw error;
  }
}

async function writeRaw(name, content) {
  const path = storagePath(name);
  const parent = path.slice(0, path.lastIndexOf('/'));
  if (parent && parent !== ROOT) await ensureFolderTree(parent);

  try {
    let result = await fileOperation({ method: 'PUT', path, body: { content }, missingIsOk: true });
    if (result === MISSING) {
      await createAndVerify(path, content);
      result = { path, created: true };
    }

    storageStatus.lastWriteAt = Date.now();
    storageStatus.lastError = null;
    storageStatus.writes += 1;
    return result;
  } catch (error) {
    if (!flatLayout && isNotFound(error)) {
      flatLayout = true;
      storageStatus.layout = 'plano';
      storageStatus.lastFolderError = error.message;
      return writeRaw(name, content);
    }
    storageStatus.lastError = error.message;
    throw new Error(`Falha ao gravar ${path}: ${error.message}`);
  }
}

async function deleteRaw(name) {
  let result = await fileOperation({ method: 'DELETE', path: storagePath(name), missingIsOk: true });
  if (result === MISSING && !flatLayout) {
    result = await fileOperation({ method: 'DELETE', path: `${ROOT}/${flatName(name)}`, missingIsOk: true });
  }
  return result === MISSING ? null : result;
}

async function listFolder(name = '') {
  const target = relativePath(resolvePath(name));
  for (const route of [`/api/folders/${encodeURI(target)}`, `/api/folders/${encodeURIComponent(`/${target}`)}`]) {
    try {
      return await request(route);
    } catch (error) {
      if (!isNotFound(error)) throw error;
    }
  }
  return [];
}

const CHUNK_DEFAULT = 3000;
const CHUNK_MIN = 512;
const CHUNK_MAX = 262144;
const LIMIT_CACHE = `${ROOT}/limits.json`;

let maxBytes = 0;
let limitPromise;

function isTooLarge(error) {
  return error.message.includes('(413)');
}

/** A API recusa arquivo grande (413). Detecta o teto e fatia o conteúdo. */
function chunkContent(content, size) {
  const parts = [];
  for (let index = 0; index < content.length; index += size) {
    parts.push(content.slice(index, index + size));
  }
  return parts;
}

function manifestOf(content) {
  if (typeof content !== 'string' || content.length > 200 || !content.startsWith('{')) return null;
  try {
    const value = JSON.parse(content);
    return value && Number.isInteger(value.__wabot_chunks) && value.__wabot_chunks > 0 ? value : null;
  } catch {
    return null;
  }
}

/** Converte a resposta do GET em texto; se vier só metadados, baixa o arquivo. */
async function textOf(path, value) {
  const content = contentOf(value);
  if (content !== null) return content;

  if (value && typeof value === 'object' && Array.isArray(value.chunks)) {
    for (const url of orderedForms(path)) {
      try {
        return await requestText(url.replace('/api/files/', '/api/download/'));
      } catch (error) {
        if (!isNotFound(error)) throw error;
      }
    }
  }

  return String(value);
}

async function readRawQuiet(name) {
  try {
    return await readRaw(name);
  } catch {
    return null;
  }
}

async function detectLimit() {
  if (maxBytes) return maxBytes;
  if (limitPromise) return limitPromise;

  limitPromise = (async () => {
    const cached = await readRawQuiet(LIMIT_CACHE);
    if (cached) {
      try {
        const value = Number(JSON.parse(cached).maxBytes);
        if (Number.isFinite(value) && value >= CHUNK_MIN) {
          maxBytes = Math.floor(value);
          storageStatus.maxBytes = maxBytes;
          return maxBytes;
        }
      } catch {
        // cache corrompido: mede de novo
      }
    }

    let best = 0;
    let failure = null;
    for (let size = 1024; size <= CHUNK_MAX; size *= 2) {
      const probe = `${ROOT}/_limite_${size}.json`;
      try {
        await writeRaw(probe, 'x'.repeat(size));
        best = size;
      } catch (error) {
        failure = error;
        break;
      } finally {
        await deleteRaw(probe).catch(() => {});
      }
    }

    // Se a falha não foi de tamanho, o armazenamento está com outro problema:
    // não inventa um limite de 512 bytes nem grava isso no cache.
    if (!best && failure && !isTooLarge(failure)) {
      storageStatus.limitError = failure.message;
      maxBytes = CHUNK_DEFAULT;
      storageStatus.maxBytes = maxBytes;
      return maxBytes;
    }

    storageStatus.limitError = null;
    maxBytes = Math.max(CHUNK_MIN, Math.floor((best || CHUNK_MIN) * 0.9));
    storageStatus.maxBytes = maxBytes;
    await writeRaw(LIMIT_CACHE, JSON.stringify({ maxBytes, at: Date.now() })).catch(() => {});
    return maxBytes;
  })().finally(() => {
    limitPromise = undefined;
  });

  return limitPromise;
}

function partPath(name, generation, index) {
  return generation ? `${name}.${generation}.part${index}` : `${name}.part${index}`;
}

/**
 * Cada gravação usa uma geração nova de partes e só então troca o manifesto.
 * Assim uma falha no meio nunca faz a leitura montar metade antiga com metade
 * nova — o manifesto antigo continua apontando para as partes antigas.
 */
async function dropParts(name, manifest) {
  if (!manifest) return;
  for (let index = 0; index < manifest.__wabot_chunks; index += 1) {
    await deleteRaw(partPath(name, manifest.gen, index)).catch(() => {});
  }
}

const knownManifests = new Map();

async function readFile(name) {
  const raw = await readRaw(name);
  const manifest = manifestOf(raw);
  if (!manifest) {
    knownManifests.delete(name);
    return raw;
  }

  knownManifests.set(name, manifest);
  const parts = [];
  for (let index = 0; index < manifest.__wabot_chunks; index += 1) {
    parts.push(await readRaw(partPath(name, manifest.gen, index)));
  }
  return parts.join('');
}

async function writeFile(name, content, attempt = 0) {
  const text = typeof content === 'string' ? content : String(content);
  const limit = text.length > CHUNK_DEFAULT ? await detectLimit() : maxBytes || CHUNK_DEFAULT;

  try {
    const willChunk = text.length > limit;
    // Só vale gastar um GET para descobrir a geração anterior quando o arquivo
    // já era fatiado; um arquivo pequeno nunca teve partes para limpar.
    let previous = knownManifests.get(name) || null;
    if (willChunk && !previous) previous = manifestOf(await readRawQuiet(name));

    if (!willChunk) {
      const result = await writeRaw(name, text);
      knownManifests.delete(name);
      await dropParts(name, previous);
      return result;
    }

    const generation = Date.now().toString(36);
    const parts = chunkContent(text, limit);
    for (let index = 0; index < parts.length; index += 1) {
      await writeRaw(partPath(name, generation, index), parts[index]);
    }

    const manifest = { __wabot_chunks: parts.length, gen: generation, bytes: text.length };
    const result = await writeRaw(name, JSON.stringify(manifest));
    knownManifests.set(name, manifest);
    await dropParts(name, previous);
    return result;
  } catch (error) {
    // Se o teto detectado estava otimista, reduz e refaz com partes menores.
    const current = maxBytes || CHUNK_DEFAULT;
    if (isTooLarge(error) && attempt < 6 && current > CHUNK_MIN) {
      maxBytes = Math.max(CHUNK_MIN, Math.floor(Math.min(current, text.length) / 2));
      storageStatus.maxBytes = maxBytes;
      await writeRaw(LIMIT_CACHE, JSON.stringify({ maxBytes, at: Date.now() })).catch(() => {});
      return writeFile(name, text, attempt + 1);
    }
    throw error;
  }
}

async function deleteFile(name) {
  const raw = await readRawQuiet(name);
  await dropParts(name, manifestOf(raw));
  knownManifests.delete(name);
  return deleteRaw(name);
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
