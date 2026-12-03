import { commandsByScope } from '../../commands.js';
import { getStatus } from '../../runtime.js';
import { formatDuration } from '../../utils/format.js';

const SCOPE_LABEL = {
  member: '👥 Membro',
  admin: '🛡️ Administração',
  owner: '👑 Dono'
};

export default {
  name: 'menu',
  description: 'Mostra o menu de comandos do bot',
  commands: ['menu', 'ajuda', 'help'],
  usage: '{prefix}menu',
  handle: async ({ reply, prefix, settings, registry }) => {
    const grouped = commandsByScope(registry);
    const status = getStatus();

    const sections = Object.entries(grouped)
      .filter(([, list]) => list.length > 0)
      .map(([scope, list]) => {
        const lines = list
          .map(entry => `• *${prefix}${entry.name}* — ${entry.description || 'sem descrição'}`)
          .join('\n');
        return `*${SCOPE_LABEL[scope]}*\n${lines}`;
      });

    const header = [
      `🤖 *${settings.botName}*`,
      `⏱️ Online há ${formatDuration(status.uptimeSeconds)}`,
      `📡 Conexão: ${status.connection}`,
      `🔑 Prefixo: *${prefix}*`,
      ''
    ].join('\n');

    await reply(`${header}${sections.join('\n\n')}`);
  }
};
