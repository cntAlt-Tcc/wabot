import storage from '../storage.js';
import logger from '../logger.js';

const FILE = 'instance.json';
const HEARTBEAT_MS = 30_000;
const STALE_MS = 90_000;
const id = `${process.env.RENDER_INSTANCE_ID || 'local'}-${Math.random().toString(36).slice(2, 8)}`;

let timer = null;
let owner = true;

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
  await storage.writeJsonDocument(FILE, { id, at: Date.now(), pid: process.pid });
}

function startHeartbeat() {
  if (timer) return;
  timer = setInterval(async () => {
    try {
      if (isForeignFresh(await readLock())) {
        if (owner) logger.warn('Outra instância assumiu o bot: esta não vai mais responder.');
        owner = false;
        return;
      }
      owner = true;
      await writeLock();
    } catch {
      // armazenamento instável: tenta de novo no próximo ciclo
    }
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

  owner = true;
  startHeartbeat();
  return { ok: true };
}

export function isInstanceOwner() {
  return owner;
}

export default { claimInstance, isInstanceOwner };
