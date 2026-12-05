import config from '../config.js';

const DEFAULT_TIMEOUT_MS = 30_000;
export const START_TIMEOUT_MS = 100_000;

const STATUS_HINTS = {
  400: 'dados inválidos',
  401: 'API Key inválida ou ausente',
  402: 'saldo insuficiente',
  403: 'acesso bloqueado',
  404: 'sala não encontrada',
  409: 'conflito com o estado da sala',
  429: 'limite de requisições excedido',
  502: 'falha da instância',
  503: 'serviço indisponível'
};

export class CupulaError extends Error {
  constructor(message, { status = 0, code = null, retryAfter = null } = {}) {
    super(message);
    this.name = 'CupulaError';
    this.status = status;
    this.code = code;
    this.retryAfter = retryAfter;
  }
}

let apiKey = '';

export function setCupulaKey(key) {
  apiKey = String(key || '').trim();
}

export function hasCupulaKey() {
  return Boolean(apiKey);
}

/** Mostra só as pontas da chave: nunca a chave inteira em mensagem ou log. */
export function maskKey(key = apiKey) {
  if (!key) return '(não configurada)';
  if (key.length <= 8) return `${key.slice(0, 2)}••••`;
  return `${key.slice(0, 4)}••••${key.slice(-4)}`;
}

function baseUrl() {
  return String(config.cupula.baseUrl || 'https://cupula.online').replace(/\/+$/, '');
}

function hintFor(status, body) {
  const detail = body?.error || body?.message || body?.code;
  const hint = STATUS_HINTS[status] || `erro ${status}`;
  return detail && typeof detail === 'string' ? `${hint} (${detail})` : hint;
}

export async function cupulaRequest(path, { method = 'GET', body, idempotencyKey, timeoutMs = DEFAULT_TIMEOUT_MS, key } = {}) {
  const token = key || apiKey;
  if (!token) throw new CupulaError('API Key não configurada. Peça ao dono usar .ffapikey.');

  const headers = { accept: 'application/json', 'X-API-Key': token };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;

  let response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs)
    });
  } catch (error) {
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    throw new CupulaError(timedOut ? `tempo esgotado (${Math.round(timeoutMs / 1000)}s)` : `falha de rede: ${error.message}`);
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new CupulaError(hintFor(response.status, data), {
      status: response.status,
      code: data?.error || data?.code || null,
      retryAfter: Number(response.headers.get('retry-after')) || null
    });
  }
  return data;
}

export function getAccount({ key } = {}) {
  return cupulaRequest('/api/account', { key });
}

export function createRoom({ modo, senha, autoStartMin, name, idempotencyKey }) {
  const body = { modo: Number(modo), senha: String(senha), auto_start_min: Number(autoStartMin) };
  if (name) body.name = String(name).slice(0, 60);
  return cupulaRequest('/api/rooms', { method: 'POST', body, idempotencyKey });
}

export function startRoom(sessionId, { idempotencyKey } = {}) {
  return cupulaRequest(`/api/rooms/${encodeURIComponent(sessionId)}/start`, {
    method: 'POST',
    idempotencyKey,
    timeoutMs: START_TIMEOUT_MS
  });
}

export function getRoomState(sessionId) {
  return cupulaRequest(`/api/rooms/${encodeURIComponent(sessionId)}`);
}

export function getRoomPlayers(sessionId) {
  return cupulaRequest(`/api/rooms/${encodeURIComponent(sessionId)}/players`);
}

export function kickPlayer(sessionId, uid) {
  return cupulaRequest(`/api/rooms/${encodeURIComponent(sessionId)}/kick`, {
    method: 'POST',
    body: { uid: String(uid) }
  });
}

export function getRoomResult(sessionId) {
  return cupulaRequest(`/api/rooms/${encodeURIComponent(sessionId)}/result`);
}

export function releaseRoom(sessionId) {
  return cupulaRequest(`/api/rooms/${encodeURIComponent(sessionId)}/release`, { method: 'POST' });
}

export default {
  CupulaError,
  START_TIMEOUT_MS,
  setCupulaKey,
  hasCupulaKey,
  maskKey,
  cupulaRequest,
  getAccount,
  createRoom,
  startRoom,
  getRoomState,
  getRoomPlayers,
  kickPlayer,
  getRoomResult,
  releaseRoom
};
