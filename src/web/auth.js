import crypto from 'node:crypto';

const COOKIE_NAME = 'wabot_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 12;

function sign(secret, payload) {
  return crypto.createHmac('sha256', secret).update(payload).digest('base64url');
}

function createSessionToken(secret, now = Date.now()) {
  const expiresAt = now + SESSION_TTL_MS;
  const payload = String(expiresAt);
  return `${payload}.${sign(secret, payload)}`;
}

function verifySessionToken(secret, token, now = Date.now()) {
  if (typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return false;

  const expected = sign(secret, payload);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;

  const expiresAt = Number(payload);
  return Number.isFinite(expiresAt) && expiresAt > now;
}

function parseCookies(header = '') {
  const cookies = {};
  for (const part of String(header).split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) cookies[name] = decodeURIComponent(value);
  }
  return cookies;
}

function serializeCookie(name, value, { maxAgeSeconds = SESSION_TTL_MS / 1000, secure = false } = {}) {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${Math.floor(maxAgeSeconds)}`
  ];
  if (secure) parts.push('Secure');
  return parts.join('; ');
}

function isSecureRequest(request) {
  return request.secure || request.headers['x-forwarded-proto'] === 'https';
}

/**
 * Portão único do painel: valida o cookie assinado. A senha nunca é comparada
 * com `===` para não vazar o tamanho do prefixo correto por timing.
 */
export function requirePanelAuth(secret) {
  return (request, response, next) => {
    const cookies = parseCookies(request.headers.cookie);
    if (verifySessionToken(secret, cookies[COOKIE_NAME])) {
      next();
      return;
    }

    if (request.path.startsWith('/api/')) {
      response.status(401).json({ ok: false, error: 'não autenticado' });
      return;
    }
    response.redirect('/painel/login');
  };
}

export function passwordMatches(expected, provided) {
  const a = Buffer.from(String(provided ?? ''));
  const b = Buffer.from(String(expected ?? ''));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function issueSessionCookie(response, secret, { secure = false } = {}) {
  response.setHeader('Set-Cookie', serializeCookie(COOKIE_NAME, createSessionToken(secret), { secure }));
}

export function clearSessionCookie(response) {
  response.setHeader('Set-Cookie', serializeCookie(COOKIE_NAME, '', { maxAgeSeconds: 0 }));
}

export function hasSession(request, secret) {
  const cookies = parseCookies(request.headers.cookie);
  return verifySessionToken(secret, cookies[COOKIE_NAME]);
}

export { COOKIE_NAME, SESSION_TTL_MS, parseCookies, serializeCookie, isSecureRequest };
export default { requirePanelAuth, passwordMatches, issueSessionCookie, clearSessionCookie, hasSession };
