import { ensureRootFolder, writeFile } from './storage.js';
import { startConnection, stopConnection, flushAuth } from './connection.js';
import { flushAllDocuments } from './utils/document.js';
import { getStatus } from './runtime.js';
import { claimInstance } from './utils/instance.js';
import logger from './logger.js';

let startupPromise;

/**
 * Sobe o WhatsApp e as pastas remotas. As etapas de armazenamento são avisos,
 * não fatais: um host lento não pode impedir o bot de conectar.
 */
export async function startServices() {
  if (!startupPromise) {
    startupPromise = boot().catch(error => {
      startupPromise = undefined;
      throw error;
    });
  }
  return startupPromise;
}

async function boot() {
  try {
    await ensureRootFolder();
    logger.info('Pasta remota do bot verificada');
  } catch (error) {
    logger.warn(`Armazenamento indisponível na subida (pasta raiz): ${error.message}`);
  }

  const claim = await claimInstance();
  if (!claim.ok) {
    startupPromise = undefined;
    logger.warn(
      `Outra instância (${claim.owner.id}) está ativa: esta não vai conectar. ` +
      'Tentando de novo em 30s.'
    );
    setTimeout(() => startServices().catch(() => {}), 30_000).unref?.();
    return;
  }

  await startConnection();

  try {
    await writeFile('runtime.json', JSON.stringify({
      lastStartedAt: new Date().toISOString(),
      status: getStatus()
    }, null, 2));
  } catch (error) {
    logger.warn(`Armazenamento indisponível na subida (runtime.json): ${error.message}`);
  }
}

/** Render envia SIGTERM no redeploy: grava tudo que estiver pendente. */
export async function flushAll() {
  await Promise.allSettled([
    flushAllDocuments(),
    flushAuth(),
    logger.flush()
  ]);
}

export async function shutdown() {
  await flushAll();
  await stopConnection();
}

export { getStatus };
export default { startServices, flushAll, shutdown };
