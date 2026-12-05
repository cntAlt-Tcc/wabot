import { menuDetails, renderMainMenu } from '../../utils/menu.js';
import { sendMenu } from '../../utils/menu-send.js';

export default {
  name: 'menu',
  description: 'Mostra o menu do bot',
  commands: ['menu', 'ajuda', 'help', 'comandos'],
  usage: '{prefix}menu',
  handle: async ({ send, reply, message, prefix, settings, pushName }) => {
    const caption = renderMainMenu({
      botName: settings.botName,
      ...menuDetails({ pushName, message }),
      prefix
    });
    await sendMenu({ send, reply, kind: 'menu', caption, message });
  }
};
