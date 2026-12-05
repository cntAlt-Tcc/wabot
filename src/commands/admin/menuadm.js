import { commandSections, menuDetails, renderMenu } from '../../utils/menu.js';
import { sendMenu } from '../../utils/menu-send.js';

export default {
  name: 'menuadm',
  description: 'Menu de comandos de administração',
  commands: ['menuadm', 'menuadmin'],
  usage: '{prefix}menuadm',
  handle: async ({ send, reply, prefix, settings, registry, pushName, message }) => {
    const caption = renderMenu({
      botName: settings.botName,
      ...menuDetails({ pushName, message }),
      prefix,
      sections: commandSections(registry, 'admin', prefix)
    });
    await sendMenu({ send, reply, kind: 'menuadm', caption, message });
  }
};
