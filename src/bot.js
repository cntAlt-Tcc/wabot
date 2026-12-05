import { ensureRootFolder, writeFile } from './storage.js';
import { startConnection, stopConnection, flushAuth } from './connection.js';
import { flushAllDocuments } from './utils/document.js';
import { getStatus } from './runtime.js';
import { claimInstance, releaseInstance, onOwnershipLost } from './utils/instance.js';
import { getRegistry } from './commands.js';
import { startRoomMonitor } from './rooms-monitor.js';
import { readSettings } from './settings.js';
import { setCupulaKey } from './utils/cupula.js';
import logger from './logger.js';

let startupPromise;
let instanceRetryTimer;
let waitingNotice = false;
let prepared = false;
const INSTANCE_RETRY_MS = 5_000;

// Duas instâncias conectadas com a mesma sessão se derrubam em loop: quando
// outra assume a trava, esta encerra o socket em vez de brigar por ele.
onOwnershipLost(() => {
  stopConnection().catch(error => logger.warn(`Falha ao encerrar a conexão após perder a instância: ${error.message}`));
});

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
  // Carrega os comandos já na subida: sem isso a primeira mensagem depois de
  // conectar espera a leitura de todas as pastas e imports.
  const commands = getRegistry().catch(error => {
    logger.warn(`Falha ao carregar os comandos: ${error.message}`);
    return null;
  });

  // Só na primeira tentativa: enquanto a trava está presa o boot repete a cada
  // 5s e não precisa reescrever a pasta nem repetir o log.
  if (!prepared) {
    try {
      await ensureRootFolder();
      logger.info('Pasta remota do bot verificada');
      prepared = true;
    } catch (error) {
      logger.warn(`Armazenamento indisponível na subida (pasta raiz): ${error.message}`);
    }
  }

  const claim = await claimInstance();
  if (!claim.ok) {
    const heartbeatAge = Math.max(0, Math.round((Date.now() - Number(claim.owner.at || 0)) / 1000));
    if (!waitingNotice) {
      waitingNotice = true;
      logger.warn(
        `Outra instância (${claim.owner.id}) está ativa (último sinal há ${heartbeatAge}s): ` +
        'aguardando a trava liberar para conectar.'
      );
    }
    if (!instanceRetryTimer) {
      instanceRetryTimer = setTimeout(() => {
        instanceRetryTimer = undefined;
        startupPromise = undefined;
        startServices().catch(error => logger.error(`Falha ao tentar iniciar o bot novamente: ${error.message}`));
      }, INSTANCE_RETRY_MS);
      instanceRetryTimer.unref?.();
    }
    return;
  }

  if (waitingNotice) {
    waitingNotice = false;
    logger.info('Trava liberada: esta instância vai conectar.');
  }

  await commands;

  // A chave da Cupula vive nas configurações: carregar aqui deixa o monitor de
  // salas pronto antes da primeira consulta de jogadores.
  try {
    const settings = await readSettings();
    setCupulaKey(settings.cupulaApiKey);
  } catch (error) {
    logger.warn(`Não foi possível carregar a API Key da Cupula: ${error.message}`);
  }

  // BOT_SKIP_CONNECT permite subir o painel sem WhatsApp (testes e diagnóstico).
  if (process.env.BOT_SKIP_CONNECT !== '1') await startConnection();

  startRoomMonitor().catch(error => logger.warn(`Monitor de salas: ${error.message}`));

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
  if (instanceRetryTimer) {
    clearTimeout(instanceRetryTimer);
    instanceRetryTimer = undefined;
  }
  await stopConnection();
  await flushAll();
  try {
    await releaseInstance();
  } catch (error) {
    logger.warn(`Não foi possível liberar a trava da instância: ${error.message}`);
  }
}

export { getStatus };
export default { startServices, flushAll, shutdown };
