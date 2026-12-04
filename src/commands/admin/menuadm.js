import { commandSections, menuDetails, renderMenu } from '../../utils/menu.js';

export default {
  name: 'menuadm',
  description: 'Menu de comandos de administração',
  commands: ['menuadm', 'menuadmin'],
  usage: '{prefix}menuadm',
  handle: async ({ reply, prefix, settings, registry, pushName, message }) => {
    await reply(renderMenu({
      botName: settings.botName,
      ownerName: settings.ownerName,
      ...menuDetails({ pushName, message }),
      prefix,
      sections: commandSections(registry, 'admin', prefix)
    }));
  }
};
