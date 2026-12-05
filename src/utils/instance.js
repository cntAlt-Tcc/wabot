import storage from '../storage.js';
import logger from '../logger.js';

const FILE = 'instance.json';
// Heartbeat curto e expiração curta: no Render a instância antiga morre no
// deploy e a nova não pode ficar 90s esperando a trava velha expirar.
const HEARTBEAT_MS = 10_000;
const STALE_MS = 40_000;
const id = `${process.env.RENDER_INSTANCE_ID || 'local'}-${Math.random().toString(36).slice(2, 8)}`;

let timer = null;
let heartbeatInFlight = Promise.resolve();
let heartbeatRunning = false;
let owner = true;
const ownershipLostListeners = new Set();

/**
 * Quem perde a trava precisa desligar o socket: sem isso as duas instâncias
 * ficam conectadas com as mesmas credenciais e o WhatsApp derruba as duas,
 * num vaivém de reconexão que nunca abre.
 */
export function onOwnershipLost(listener) {
  ownershipLostListeners.add(listener);
  return () => ownershipLostListeners.delete(listener);
}

function stopHeartbeat() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

async function readLock() {
  try {
    const data = await storage.readJsonDocument(FILE, null);
    return data && typeof data === 'object' ? data : null;
  } catch {
    return null;
  }
}

function isForeignFresh(lock) {
  return Boolean(lock?.id && lock.id !== id && Date.now() - Number(lock.at || 0) < STALE_MS);
}

async function writeLock() {
  let lock = { id, at: Date.now(), pid: process.pid };
  // O host de armazenamento estoura o tempo de vez em quando. Uma nova
  // tentativa evita que o heartbeat falhe e outra instância assuma a trava.
  try {
    await storage.writeJsonDocument(FILE, lock);
  } catch (error) {
    lock = { ...lock, at: Date.now() };
    await new Promise(resolve => setTimeout(resolve, 1_000));
    await storage.writeJsonDocument(FILE, lock);
  }
  return lock;
}

/**
 * Só perde a posse para quem gravou DEPOIS de nós. O host de armazenamento
 * pode devolver uma cópia atrasada (cache) logo após a gravação; comparar
 * apenas o id fazia o bot recusar a trava para sempre e nunca conectar.
 */
export function shouldYieldTo(lock, writtenAt) {
  if (!lock?.id || lock.id === id) return false;
  return Number(lock.at || 0) > Number(writtenAt || 0);
}

function startHeartbeat() {
  if (timer) return;
  timer = setInterval(() => {
    if (heartbeatRunning) return;
    heartbeatRunning = true;
    heartbeatInFlight = (async () => {
      try {
        if (isForeignFresh(await readLock())) {
          if (!owner) return;
          owner = false;
          stopHeartbeat();
          logger.warn('Outra instância assumiu o bot: desconectando o WhatsApp desta para não duplicar respostas.');
          for (const listener of ownershipLostListeners) {
            try {
              listener();
            } catch (error) {
              logger.warn(`Falha ao reagir à perda da instância: ${error.message}`);
            }
          }
          return;
        }
        owner = true;
        await writeLock();
      } catch (error) {
        logger.warn(`Falha ao renovar a trava da instância: ${error.message}`);
      } finally {
        heartbeatRunning = false;
      }
    })();
  }, HEARTBEAT_MS);
  timer.unref?.();
}

/**
 * Duas instâncias conectadas com a mesma sessão fazem o WhatsApp derrubar uma
 * e o bot responder cada comando duas vezes. O Render pode manter a instância
 * antiga viva durante um deploy; esta trava garante que só uma responda.
 */
export async function claimInstance() {
  const current = await readLock();
  if (isForeignFresh(current)) {
    owner = false;
    return { ok: false, owner: current };
  }

  let written;
  try {
    written = await writeLock();
  } catch (error) {
    // Sem armazenamento não há como coordenar: segue como instância única.
    logger.warn(`Não foi possível registrar a instância: ${error.message}`);
    return { ok: true };
  }

  // Confirma a posse: se a instância antiga ainda estiver viva (e só lenta),
  // ela reescreve o próprio id depois de nós e nós saímos antes de abrir o
  // socket. Duas conexões com a mesma sessão fazem o WhatsApp derrubar as duas.
  await new Promise(resolve => setTimeout(resolve, 1_000));
  const confirm = await readLock().catch(() => null);
  if (shouldYieldTo(confirm, written.at)) {
    owner = false;
    return { ok: false, owner: confirm };
  }

  owner = true;
  startHeartbeat();
  return { ok: true };
}

export async function releaseInstance() {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
  owner = false;
  await heartbeatInFlight;

  const current = await readLock();
  if (current?.id !== id) return false;

  await storage.deleteFile(FILE);
  logger.info('Trava da instância liberada');
  return true;
}

export function isInstanceOwner() {
  return owner;
}

/** Identificação da instância atual (usada no diagnóstico do painel). */
export function instanceInfo() {
  return {
    id,
    owner,
    heartbeatMs: HEARTBEAT_MS,
    staleMs: STALE_MS,
    heartbeatRunning: Boolean(timer)
  };
}

export default { claimInstance, releaseInstance, isInstanceOwner, onOwnershipLost, instanceInfo };
