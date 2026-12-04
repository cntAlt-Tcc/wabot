import { flushAuth } from '../../connection.js';
import logger from '../../logger.js';

export default {
  name: 'restart',
  description: 'Reinicia o processo do bot',
  commands: ['restart', 'reiniciar', 'reniciar'],
  usage: '{prefix}restart',
  handle: async ({ reply }) => {
    await reply('🔄 Reiniciando o bot...');
    await flushAuth().catch(() => {});
    await logger.flush().catch(() => {});
    logger.warn('Reinício solicitado pelo dono');
    setTimeout(() => process.exit(0), 500);
  }
};
