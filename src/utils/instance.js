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
  const lock = { id, at: Date.now(), pid: process.pid };
  // O host de armazenamento estoura o tempo de vez em quando. Uma nova
  // tentativa evita que o heartbeat falhe e outra instância assuma a trava.
  try {
    await storage.writeJsonDocument(FILE, lock);
  } catch (error) {
    await new Promise(resolve => setTimeout(resolve, 1_000));
    await storage.writeJsonDocument(FILE, { ...lock, at: Date.now() });
  }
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

  try {
    await writeLock();
  } catch (error) {
    // Sem armazenamento não há como coordenar: segue como instância única.
    logger.warn(`Não foi possível registrar a instância: ${error.message}`);
    return { ok: true };
  }

  // Confirma a posse: se a instância antiga ainda estiver viva (e só lenta),
  // ela reescreve o próprio id e nós saímos antes de abrir o socket. Duas
  // conexões com a mesma sessão fazem o WhatsApp derrubar as duas.
  await new Promise(resolve => setTimeout(resolve, 2_000));
  const confirm = await readLock().catch(() => null);
  if (confirm && confirm.id && confirm.id !== id) {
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

export default { claimInstance, releaseInstance, isInstanceOwner, onOwnershipLost };
