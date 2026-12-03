import { renderMenu } from '../../utils/menu.js';
import { getStatus } from '../../runtime.js';
import { formatDuration } from '../../utils/format.js';

export default {
  name: 'menu',
  description: 'Mostra o menu de comandos do bot',
  commands: ['menu', 'ajuda', 'help'],
  usage: '{prefix}menu',
  handle: async ({ reply, prefix, settings, registry, pushName }) => {
    const status = getStatus();

    const text = renderMenu({
      botName: settings.botName,
      userName: pushName || 'Usuário',
      sections: [
        {
          title: 'MENU PRINCIPAL',
          items: [
            `${prefix}menumemb`,
            `${prefix}menuadm`,
            `${prefix}menudono`,
            `${prefix}ping`
          ]
        },
        {
          title: 'STATUS',
          items: [
            `Online há ${formatDuration(status.uptimeSeconds)}`,
            `Conexão: ${status.connection}`,
            `Comandos: ${registry.list.length}`
          ]
        }
      ]
    });

    await reply(text);
  }
};
