import makeWASocket, {
  Browsers,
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
  countReconnect,
  noteRecentMessage
} from './runtime.js';
import { attachHandlers } from './handler.js';
import { isInstanceOwner } from './utils/instance.js';
import { contentKind, outgoingText } from './utils/message.js';

const baileysLogger = pino({ level: process.env.BAILEYS_LOG_LEVEL || 'silent' });

const MIN_RECONNECT_MS = 3_000;
const MAX_RECONNECT_MS = 60_000;
// 428/440 significam que o servidor encerrou ou substituiu este stream: quase
// sempre outra conexão com as mesmas credenciais. Reconectar em 3s só alimenta
// o vaivém, então o primeiro atraso já é maior.
const CONFLICT_RECONNECT_MS = 15_000;
const CONFLICT_CODES = new Set([
  DisconnectReason.connectionClosed ?? 428,
  DisconnectReason.connectionReplaced ?? 440
]);
// 515 é o pedido de reinício que o WhatsApp manda logo depois de aceitar o
// pareamento. Não é falha: reconectar na hora é o que conclui a sessão.
const RESTART_REQUIRED = DisconnectReason.restartRequired ?? 515;
const RESTART_RECONNECT_MS = 1_500;

let socket = null;
let auth = null;
let authReady = null;
let started = false;
let stopping = false;
let reconnectAttempts = 0;
let reconnectTimer = null;
let handlersAttachedFor = null;
let socketAlive = false;
let building = null;
let sessionClear = null;
// Sessão descartada (401, 403 ou desconexão pelo painel): só um pedido
// explícito de QR/pareamento volta a abrir socket. Sem isso o keep-alive do
// `/on` reabre a conexão a cada 30s com credenciais mortas e o 401 vira loop.
let sessionInvalidated = false;
// 500 é o código que o Baileys usa quando não reconhece o motivo do stream:
// pode ser só um tropeço de rede. Só descartamos a sessão depois de insistir.
let badSessionAttempts = 0;
const MAX_BAD_SESSION_RETRIES = 2;
const BAD_SESSION_RECONNECT_MS = 10_000;

export function shouldRetryBadSession(statusCode, attempts = badSessionAttempts) {
  return statusCode === DisconnectReason.badSession && attempts < MAX_BAD_SESSION_RETRIES;
}

/** Descarta a sessão e espera a limpeza terminar antes de qualquer reconexão. */
function invalidateSession(authState) {
  const clearing = Promise.resolve()
    .then(() => authState?.clear?.())
    .catch(error => logger.warn(`Falha ao apagar a sessão: ${error.message}`))
    .finally(() => {
      if (sessionClear === clearing) sessionClear = null;
    });
  sessionClear = clearing;
  return clearing;
}

async function clearSession() {
  // Mesmo sem estado em memória há credenciais remotas a sobrescrever: senão
  // desconectar num processo recém-iniciado deixaria a sessão antiga gravada.
  if (!auth) {
    auth = createStorageAuthState({
      onError: error => logger.warn(`Autenticação: falha ao gravar no armazenamento (${error.message})`)
    });
  }
  // Depois do clear o estado em memória é a fonte da verdade: recarregar do
  // arquivo traria de volta a sessão que acabou de ser descartada (e outra
  // instância do bot pode reescrevê-la a qualquer momento).
  authReady = null;
  return invalidateSession(auth);
}

async function getAuth() {
  // Um pareamento pedido logo depois de um 401 podia recarregar as credenciais
  // que ainda estavam sendo apagadas e cair no mesmo 401 em loop.
  if (sessionClear) await sessionClear;
  if (!auth) {
    auth = createStorageAuthState({
      onError: error => logger.warn(`Autenticação: falha ao gravar no armazenamento (${error.message})`)
    });
  }
  if (!authReady) {
    authReady = auth.getState().then(state => {
      const numero = state.creds?.me?.id?.split(':')[0]?.split('@')[0] || null;
      logger.info(
        `Estado de autenticação carregado da API de armazenamento (registrado=${Boolean(state.creds?.registered)}` +
        `${numero ? `, número=${numero}` : ''})`
      );
      if (!state.creds?.registered) {
        logger.warn('Nenhuma sessão registrada no armazenamento: este boot vai pedir QR Code.');
      }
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
    // Um descritor fora do padrão faz o WhatsApp recusar o pareamento (401).
    browser: Browsers.ubuntu('Chrome'),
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

  trackSentMessages(sock);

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

  // handleConnectionUpdate ignora eventos de socket que não é o atual, então
  // publicamos antes de qualquer evento de conexão/QR chegar.
  socket = sock;
  return sock;
}

// Tudo que o bot envia passa por sock.sendMessage: registramos aqui para o
// "chat" do painel mostrar as duas pontas da conversa.
function trackSentMessages(sock) {
  if (sock.__tracksSent) return;
  sock.__tracksSent = true;
  const original = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...args) => {
    const [jid, content] = args;
    const result = await original(...args);
    try {
      noteRecentMessage({
        chatJid: jid,
        chatName: null,
        isGroup: Boolean(jid?.endsWith?.('@g.us')),
        fromMe: true,
        fromJid: null,
        fromName: 'Bot',
        text: outgoingText(content),
        kind: contentKind(content)
      });
    } catch (error) {
      logger.warn(`Falha ao registrar mensagem enviada: ${error.message}`);
    }
    return result;
  };
}

function handleConnectionUpdate(sock, update) {
  // Um socket antigo pode continuar emitindo eventos depois de substituído;
  // só o socket atual pode mudar o estado global.
  if (sock !== socket) return;
  const { connection, lastDisconnect, qr } = update;

  if (qr) {
    setQr(qr);
    // Um QR novo é um pareamento novo: o backoff das quedas anteriores não
    // pode continuar contando, senão o primeiro tropeço já espera 60s.
    reconnectAttempts = 0;
    logger.info('QR Code gerado — abra o /painel para conectar o número');
  }

  if (connection === 'connecting') {
    setConnection('connecting');
  }

  if (connection === 'open') {
    reconnectAttempts = 0;
    badSessionAttempts = 0;
    setConnection('open');
    setMe({
      id: sock.user?.id || null,
      name: sock.user?.name || null,
      number: (sock.user?.id || '').split(':')[0].split('@')[0] || null
    });
    logger.success(`Conectado ao WhatsApp como ${sock.user?.name || sock.user?.id || 'desconhecido'}`);
    // As credenciais acabaram de mudar (pareamento/conexão): grava já, sem
    // depender do debounce, para um restart não perder a sessão.
    auth?.stats?.().then(setAuth).catch(() => {});
    auth?.flushNow?.()
      .then(() => auth?.verify?.())
      .then(result => {
        if (!result) return;
        setAuth({
          savedRegistered: result.registered,
          savedNumber: result.me ? result.me.split(':')[0].split('@')[0] : null,
          savedBytes: result.bytes,
          savedAt: Date.now(),
          savedError: result.error || null
        });
        if (result.registered) {
          logger.info(`Sessão gravada na API (${result.bytes} bytes, número=${result.me || '?'})`);
        } else {
          logger.warn(`A API não guardou uma sessão registrada${result.error ? `: ${result.error}` : ''}. O próximo boot vai pedir QR.`);
        }
      })
      .catch(error => logger.warn(`Não consegui conferir a sessão gravada: ${error.message}`));
  }

  if (connection === 'close') {
    socketAlive = false;
    const statusCode = lastDisconnect?.error?.output?.statusCode;
    const reason = lastDisconnect?.error?.message || 'conexão encerrada';

    const banned = statusCode === DisconnectReason.forbidden;
    if (shouldRetryBadSession(statusCode)) {
      // Código 500 sem motivo claro (o Baileys usa 500 como "desconhecido"):
      // reconectar antes de apagar credenciais que podem estar boas.
      badSessionAttempts += 1;
      logger.warn(
        `Conexão caiu com 500 (motivo não identificado). Reconectando em ${BAD_SESSION_RECONNECT_MS / 1000}s ` +
        `(tentativa ${badSessionAttempts}/${MAX_BAD_SESSION_RETRIES}).`
      );
      setConnection('reconnecting', new Error(reason));
      auth?.flushNow?.().catch(() => {});
      if (!stopping) scheduleReconnect(BAD_SESSION_RECONNECT_MS);
      return;
    }

    if (banned || statusCode === DisconnectReason.loggedOut || statusCode === DisconnectReason.badSession) {
      // Sessão inválida não se recupera reconectando. Descartar o socket e o
      // estado em memória é obrigatório: sem isso o próximo pareamento reusa
      // credenciais velhas e o WhatsApp devolve 401 de novo, em loop. No 403
      // (banimento) reconectar também só piora, então a sessão é descartada.
      const mensagem = banned
        ? 'Número bloqueado pelo WhatsApp. O bot não vai reconectar; conecte outro número pelo painel.'
        : statusCode === DisconnectReason.loggedOut
          ? 'Sessão encerrada no WhatsApp. Gere um novo código no painel.'
          : 'Sessão inválida. Conecte o número novamente pelo painel.';
      socket = null;
      started = false;
      handlersAttachedFor = null;
      reconnectAttempts = 0;
      // Outra instância pode estar conectada com estas mesmas credenciais: quem
      // apaga o arquivo compartilhado aqui faz o próximo deploy pedir QR Code.
      if (!isInstanceOwner()) {
        if (reconnectTimer) {
          clearTimeout(reconnectTimer);
          reconnectTimer = null;
        }
        authReady = null;
        setConnection('closed', new Error('Outra instância do bot assumiu a conexão.'));
        logger.warn(
          `Conexão encerrada (código ${statusCode}) em uma instância sem a trava: ` +
          'não vou apagar a sessão que a outra instância está usando.'
        );
        return;
      }
      sessionInvalidated = true;
      // O código exibido no painel não vale mais: o socket que o emitiu morreu.
      setPairing(null, null);
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      // O estado em memória é reaproveitado já limpo: reler o arquivo depois
      // disso é o que trazia a sessão morta de volta na reconexão.
      authReady = null;
      setConnection('logged_out', new Error(mensagem));
      logger.warn(banned
        ? `${mensagem} (código ${statusCode})`
        : `${mensagem} (código ${statusCode} — sessão removida no WhatsApp ou outra conexão usando estas credenciais)`);
      invalidateSession(auth);
      return;
    }

    // Grava as credenciais antes de reconectar: no 515 (pareamento concluído)
    // o restart acontece em seguida e a sessão precisa estar salva.
    auth?.saveCreds?.().catch(() => {});
    auth?.flushNow?.().catch(error => logger.warn(`Falha ao gravar credenciais antes de reconectar: ${error.message}`));

    if (statusCode === RESTART_REQUIRED) {
      // Sem espera longa aqui: o pareamento fica pendente no celular e, quando
      // o socket volta tarde, o WhatsApp já considera a sessão encerrada (401).
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      reconnectAttempts = 0;
      if (stopping) return;
      setConnection('connecting');
      logger.info('WhatsApp pediu reinício depois do pareamento. Reconectando agora.');
      scheduleReconnect(RESTART_RECONNECT_MS);
      return;
    }

    setConnection('reconnecting', new Error(reason));
    if (stopping) return;

    reconnectAttempts += 1;
    countReconnect();
    const conflict = CONFLICT_CODES.has(statusCode);
    if (conflict && !isInstanceOwner()) {
      setConnection('closed', new Error('Outra instância está conectada com esta sessão.'));
      logger.warn('Conexão substituída por outra instância: esta vai parar de tentar reconectar.');
      return;
    }
    const base = conflict ? CONFLICT_RECONNECT_MS : MIN_RECONNECT_MS;
    const delay = Math.min(base * 2 ** (reconnectAttempts - 1), MAX_RECONNECT_MS);
    const codigo = statusCode ? `, código ${statusCode}` : '';
    const dica = conflict ? ' — outra conexão está usando esta sessão' : '';
    logger.warn(`Conexão caiu (${reason}${codigo}${dica}). Reconectando em ${Math.round(delay / 1000)}s (tentativa ${reconnectAttempts})`);
    scheduleReconnect(delay);
  }
}

async function closeSocket(previous) {
  if (!previous) return;
  try { previous.ev?.removeAllListeners?.(); } catch { /* socket já morto */ }
  try { await previous.end?.(undefined); } catch { /* idem */ }
  try { previous.ws?.close?.(); } catch { /* idem */ }
}

/**
 * Cada socket novo fecha o anterior. Sem isso, reconexões e chamadas
 * concorrentes deixam vários sockets vivos — e o bot responde o mesmo
 * comando uma vez por socket.
 */
function replaceSocket() {
  if (building) return building;
  building = (async () => {
    const previous = socket;
    socket = null;
    socketAlive = false;
    handlersAttachedFor = null;
    await closeSocket(previous);
    const next = await buildSocket();
    socketAlive = true;
    return next;
  })().finally(() => { building = null; });
  return building;
}

function scheduleReconnect(delay) {
  if (stopping || reconnectTimer) return;
  reconnectTimer = setTimeout(async () => {
    reconnectTimer = null;
    if (stopping) return;
    try {
      await replaceSocket();
    } catch (error) {
      logger.error(`Falha ao reconectar: ${error.message}`);
      scheduleReconnect(Math.min(delay * 2, MAX_RECONNECT_MS));
    }
  }, delay);
  reconnectTimer.unref?.();
}

export async function startConnection() {
  // Sessão descartada espera o pedido de QR/pareamento: reabrir sozinho com
  // credenciais mortas só repete o 401.
  if (sessionInvalidated) {
    setConnection('logged_out', new Error('Sessão desconectada. Gere um novo QR Code ou peça um código de pareamento no painel.'));
    return null;
  }
  // Sem a trava, abrir o socket aqui criaria uma segunda conexão com a mesma
  // sessão: o WhatsApp derruba as duas (401/428) e nenhuma fica de pé.
  if (!isInstanceOwner()) {
    const error = new Error('Outra instância do bot está ativa. Aguarde alguns segundos e tente de novo.');
    logger.warn(`Conexão recusada: ${error.message}`);
    setConnection('closed', error);
    throw error;
  }
  if (started && socket && (socketAlive || reconnectTimer)) return socket;
  if (building) return building;
  stopping = false;
  started = true;
  setConnection('connecting');
  try {
    await replaceSocket();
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
  if (isConnected()) throw new Error('O bot já está conectado. Desconecte antes de parear outro número.');

  // Credenciais de uma sessão que o WhatsApp já encerrou fazem o socket cair em
  // 401 antes de o código ser aceito. Parear número novo começa do zero.
  if ((await authStats())?.registered) await clearSession();

  // Socket morto não serve para parear: precisa nascer outro.
  if (!socket || !socketAlive) {
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    await restartForQr();
  }

  const code = await socket.requestPairingCode(number);
  // Pareamento em andamento zera o backoff: a queda seguinte (inclusive o 515
  // de reinício) não deve esperar o atraso acumulado das tentativas antigas.
  reconnectAttempts = 0;
  setPairing(code, number);
  logger.info(`Código de pareamento gerado para ${number}: ${code}`);
  return code;
}

export async function logout() {
  stopping = true;
  sessionInvalidated = true;
  const current = socket;
  const wasAlive = socketAlive;
  socket = null;
  socketAlive = false;
  handlersAttachedFor = null;
  started = false;
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  try {
    // Em socket já fechado o logout só gera ruído de "Connection Closed".
    if (current && wasAlive) await current.logout();
  } catch (error) {
    logger.warn(`Logout no WhatsApp falhou (seguindo com limpeza local): ${error.message}`);
  }
  // A limpeza fala com o armazenamento (e ele demora): o painel responde na
  // hora e quem for parear de novo espera `sessionClear` em getAuth().
  clearSession().catch(error => logger.warn(`Falha ao limpar a sessão: ${error.message}`));
  setConnection('logged_out', new Error('Desconectado pelo painel.'));
  stopping = false;
  logger.warn('Sessão do WhatsApp desconectada pelo painel');
}

/** Reinicia a conexão mantendo a sessão (ferramenta do painel). */
export async function restartConnection() {
  await stopConnection();
  sessionInvalidated = false;
  return startConnection();
}

/** Descarta o socket atual e abre outro, para gerar um QR novo. */
export async function restartForQr() {
  await stopConnection();
  sessionInvalidated = false;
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
  socketAlive = false;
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
