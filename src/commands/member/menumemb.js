import { commandSections, menuDetails, renderMenu } from '../../utils/menu.js';
import { sendMenu } from '../../utils/menu-send.js';

export default {
  name: 'menumemb',
  description: 'Menu de comandos para membros',
  commands: ['menumemb', 'menumembro'],
  usage: '{prefix}menumemb',
  handle: async ({ send, reply, prefix, settings, registry, pushName, message }) => {
    const caption = renderMenu({
      botName: settings.botName,
      ...menuDetails({ pushName, message }),
      prefix,
      sections: commandSections(registry, 'member', prefix)
    });
    await sendMenu({ send, reply, kind: 'menumemb', caption, message });
  }
};
