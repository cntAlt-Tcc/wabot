import { getStatus } from '../../runtime.js';
import { formatDuration } from '../../utils/format.js';

export default {
  name: 'ping',
  description: 'Mostra a latência e o tempo online',
  commands: ['ping', 'pong'],
  usage: '{prefix}ping',
  handle: async ({ reply }) => {
    const started = Date.now();
    await reply('🏓 Calculando...');
    const latency = Date.now() - started;
    const status = getStatus();
    await reply([
      `🏓 *Pong!*`,
      `⚡ Latência: ${latency}ms`,
      `⏱️ Online há ${formatDuration(status.uptimeSeconds)}`,
      `💾 Memória: ${status.memoryMb} MB`
    ].join('\n'));
  }
};
