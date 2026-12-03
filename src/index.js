import config, { validateConfig } from './config.js';
import logger from './logger.js';
import { createApp } from './web/app.js';
import { startServices, shutdown } from './bot.js';
import { getStatus } from './runtime.js';

validateConfig();

const app = createApp({ ensureStarted: startServices });

const server = app.listen(config.port, () => {
  logger.info(`Servidor do painel ouvindo na porta ${config.port}`);
  logger.info(`Painel disponível em ${config.publicUrl || `http://localhost:${config.port}`}/painel`);
});

startServices().catch(error => {
  logger.error(`Falha ao iniciar o bot: ${error.message}`);
});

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
