import config, { validateConfig } from './config.js';
import logger from './logger.js';
import { createApp } from './web/app.js';
import { startServices, shutdown } from './bot.js';
import { getStatus } from './runtime.js';
import storage from './storage.js';

validateConfig();

const app = createApp({ ensureStarted: startServices });

const server = app.listen(config.port, () => {
  logger.info(`Servidor do painel ouvindo na porta ${config.port}`);
  logger.info(`Painel disponível em ${config.publicUrl || `http://localhost:${config.port}`}/painel`);
});

if (config.storage.timeoutMs < 8000) {
  logger.warn(`CONFIG_STORAGE_TIMEOUT_MS=${config.storage.timeoutMs}ms é curto demais para a API; use pelo menos 15000.`);
}

startServices().catch(error => {
  logger.error(`Falha ao iniciar o bot: ${error.message}`);
});

// Mede o limite de tamanho por arquivo antes do primeiro pre-key.json grande.
storage.detectLimit()
  .then(limit => logger.info(`Limite por arquivo no armazenamento: ~${limit} bytes`))
  .catch(error => logger.warn(`Não consegui medir o limite de tamanho do armazenamento: ${error.message}`));

let shuttingDown = false;
for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, () => {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.warn(`Recebido ${signal}: gravando estado e encerrando`);
    shutdown()
      .catch(error => logger.error(`Falha ao gravar estado na saída: ${error.message}`))
      .finally(() => {
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 3000).unref();
      });
  });
}

process.on('unhandledRejection', reason => {
  logger.error(`Promessa rejeitada não tratada: ${reason?.message || reason}`);
});

process.on('uncaughtException', error => {
  logger.error(`Erro crítico não capturado: ${error.message}`);
  if (error.message.includes('ENOTFOUND') || error.message.includes('timeout')) return;
  shutdown().finally(() => process.exit(1));
});

// Um restart silencioso (ex.: OOM do Render) é visível no /on.
setInterval(() => {
  const status = getStatus();
  if (status.connection === 'open') logger.info(`Keep-alive interno: conexão aberta há ${Math.round((Date.now() - status.connectedAt) / 1000)}s`);
}, 30 * 60 * 1000).unref();
