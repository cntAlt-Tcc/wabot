import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  isJidBroadcast,
  isJidNewsletter,
  isJidStatusBroadcast,
  makeCacheableSignalKeyStore
} from 'baileys';
import pino from 'pino';
import { createStorageAuthState } from './remote-auth-state.js';
import logger from './logger.js';
import {
  setConnection,
  setQr,
  setPairing,
  setMe,
  setAuth,
  countReconnect
} from './runtime.js';
import { attachHandlers } from './handler.js';

const baileysLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' });

const MIN_RECONNECT_MS = 3_000;
const MAX_RECONNECT_MS = 60_000;

let socket = null;
let auth = null;
let authReady = null;
let started = false;
let stopping = false;
let reconnectAttempts = 0;
let reconnectTimer = null;
let handlersAttachedFor = null;

async function getAuth() {
  if (!auth) {
    auth = createStorageAuthState({
      onError: error => logger.warn(`Autenticação: falha ao gravar no armazenamento (${error.message})`)
    });
  }
  if (!authReady) {
    authReady = auth.getState().then(state => {
      logger.info('Estado de autenticação carregado da API apifile');
      return state;
    }).catch(error => {
      // Sem isso uma falha no boot (host frio) envenenaria todas as tentativas.
      authReady = null;
      auth = null;
      throw error;
    });
  }
  return { auth, state: await authReady };
}

async function buildSocket() {
  const { auth: authState, state } = await getAuth();
  const { version } = await fetchLatestBaileysVersion().catch(() => ({ version: undefined }));

  const sock = makeWASocket({
    version,
    auth: {
      creds: state.creds,
      keys: makeCacheableSignalKeyStore(state.keys, baileysLogger)
    },
    logger: baileysLogger,
    browser: ['WaBot', 'Chrome', '1.0.0'],
    defaultQueryTimeoutMs: 60_000,
    connectTimeoutMs: 30_000,
    keepAliveIntervalMs: 25_000,
    retryRequestDelayMs: 3_000,
    maxMsgRetryCount: 5,
    markOnlineOnConnect: false,
    syncFullHistory: false,
    emitOwnEvents: false,
    shouldSyncHistoryMessage: () => false,
    shouldIgnoreJid: jid => isJidBroadcast(jid) || isJidStatusBroadcast(jid) || isJidNewsletter(jid)
  });

  sock.ev.on('creds.update', async () => {
    try {
      await authState.saveCreds();
    } catch (error) {
      logger.warn(`Falha ao salvar credenciais: ${error.message}`);
    }
  });

  sock.ev.on('connection.update', update => handleConnectionUpdate(sock, update));

  if (handlersAttachedFor !== sock) {
    attachHandlers(sock, { logger, onAuthRefresh: () => auth?.stats?.().then(setAuth).catch(() => {}) });
    handlersAttachedFor = sock;
  }

  return sock;
}

function handleConnectionUpdate(sock, update) {
  // Um socket antigo pode continuar emitindo eventos depois de substituído;
  // só o socket atual pode mudar o estado global.
  if (sock !== socket) return;
  const { connection, lastDisconnect, qr } = update;

  if (qr) {
    setQr(qr);
    logger.info('QR Code gerado — abra o /painel para conectar o número');
  }

  if (connection === 'connecting') {
    setConnection('connecting');
  }

  if (connection === 'open') {
    reconnectAttempts = 0;
    setConnection('open');
    setMe({
      id: sock.user?.id || null,
      name: sock.user?.name || null,
      number: (sock.user?.id || '').split(':')[0].split('@')[0] || null
    });
    logger.success(`Conectado ao WhatsApp como ${sock.user?.name || sock.user?.id || 'desconhecido'}`);
    // As credenciais acabaram de mudar (pareamento/conexão): grava já, sem
    // depender do debounce, para um restart não perder a sessão.
    auth?.flushNow?.().catch(() => {});
    auth?.stats?.().then(setAuth).catch(() => {});
  }

  if (connection === 'close') {
    const statusCode = lastDisconnect?.error?.output?.statusCode;
    const reason = lastDisconnect?.error?.message || 'conexão encerrada';

    if (statusCode === DisconnectReason.loggedOut || statusCode === DisconnectReason.badSession) {
      // Sessão inválida não se recupera reconectando: limpa e pede novo pareamento.
      const mensagem = statusCode === DisconnectReason.loggedOut
        ? 'Sessão encerrada no WhatsApp. Conecte o número novamente.'
        : 'Sessão inválida. Conecte o número novamente pelo painel.';
      setConnection('logged_out', new Error(mensagem));
      logger.warn(mensagem);
      auth?.clear?.().catch(() => {});
      return;
    }

    setConnection('reconnecting', new Error(reason));
    if (stopping) return;

    reconnectAttempts += 1;
    countReconnect();
    const delay = Math.min(MIN_RECONNECT_MS * 2 ** (reconnectAttempts - 1), MAX_RECONNECT_MS);
    logger.warn(`Conexão caiu (${reason}). Reconectando em ${Math.round(delay / 1000)}s (tentativa ${reconnectAttempts})`);
    scheduleReconnect(delay);
  }
}

function scheduleReconnect(delay) {
  if (stopping || reconnectTimer) return;
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (stopping) return;
    try {
      socket = await buildSocket();
    } catch (error) {
      logger.error(`Falha ao reconectar: ${error.message}`);
      scheduleReconnect(Math.min(delay * 2, MAX_RECONNECT_MS));
    }
  }, delay);
  reconnectTimer.unref?.();
}

export async function startConnection() {
  if (started && socket) return socket;
  stopping = false;
  started = true;
  setConnection('connecting');
  try {
    socket = await buildSocket();
  } catch (error) {
    started = false;
    setConnection('closed', error);
    throw error;
  }
  return socket;
}

export function getSocket() {
  return socket;
}

export function isConnected() {
  return Boolean(socket?.user);
}

/**
 * Pede o código de pareamento para um número. Precisa de uma conexão recém
 * aberta (sem QR consumido); se já houver socket em pareamento, usamos ele.
 */
export async function requestPairingCode(rawNumber) {
  const number = String(rawNumber || '').replace(/\D/g, '');
  if (number.length < 10) throw new Error('Número inválido. Use DDI + DDD + número, ex: 5511999999999');

  if (!socket) await startConnection();

  // O socket já registrado não aceita pareamento: é preciso limpar e começar de novo.
  if (socket?.user || socket?.authState?.creds?.registered) {
    throw new Error('O bot já está conectado. Desconecte antes de parear outro número.');
  }

  const code = await socket.requestPairingCode(number);
  setPairing(code, number);
  logger.info(`Código de pareamento gerado para ${number}: ${code}`);
  return code;
}

export async function logout() {
  stopping = true;
  const current = socket;
  socket = null;
  handlersAttachedFor = null;
  started = false;
  try {
    if (current) await current.logout();
  } catch (error) {
    logger.warn(`Logout no WhatsApp falhou (seguindo com limpeza local): ${error.message}`);
  }
  if (auth) await auth.clear().catch(() => {});
  auth = null;
  authReady = null;
  setConnection('logged_out', new Error('Desconectado pelo painel.'));
  stopping = false;
  logger.warn('Sessão do WhatsApp desconectada pelo painel');
}

/** Descarta o socket atual e abre outro, para gerar um QR novo. */
export async function restartForQr() {
  await stopConnection();
  return startConnection();
}

export async function stopConnection() {
  stopping = true;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  const current = socket;
  socket = null;
  handlersAttachedFor = null;
  started = false;
  try {
    if (current?.end) current.end(undefined);
  } catch {
    // encerramento best-effort
  }
  if (auth) await auth.flushNow().catch(() => {});
}

export async function flushAuth() {
  if (auth) await auth.flushNow().catch(() => {});
}

/** Estatísticas da sessão (só memória, sem rede). */
export async function authStats() {
  if (!auth) return null;
  try {
    return await auth.stats();
  } catch {
    return null;
  }
}

export default { startConnection, getSocket, isConnected, requestPairingCode, logout, stopConnection, flushAuth, restartForQr, authStats };
