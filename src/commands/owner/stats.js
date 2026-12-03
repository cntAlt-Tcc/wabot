import { getStatus } from '../../runtime.js';
import { formatDuration } from '../../utils/format.js';

export default {
  name: 'stats',
  description: 'Mostra o status completo do bot',
  commands: ['stats', 'status'],
  usage: '{prefix}stats',
  handle: async ({ reply, registry }) => {
    const status = getStatus();
    await reply([
      `📊 *Status do bot*`,
      `📡 Conexão: ${status.connection}`,
      `⏱️ Online há ${formatDuration(status.uptimeSeconds)}`,
      `📱 Número: ${status.me?.number || '-'}`,
      `👤 Nome: ${status.me?.name || '-'}`,
      `💾 Memória: ${status.memoryMb} MB`,
      `📥 Recebidas: ${status.counters.messagesReceived}`,
      `📤 Enviadas: ${status.counters.messagesSent}`,
      `⚙️ Comandos executados: ${status.counters.commandsRun}`,
      `🔄 Reconexões: ${status.counters.reconnects}`,
      `🧩 Comandos carregados: ${registry.list.length}`,
      `🔐 Sessão registrada: ${status.auth.registered ? 'sim' : 'não'}`,
      status.lastError ? `⚠️ Último erro: ${status.lastError}` : null
    ].filter(Boolean).join('\n'));
  }
};
