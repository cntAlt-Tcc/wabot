import { commandSections, menuDetails, renderMenu } from '../../utils/menu.js';

export default {
  name: 'menumemb',
  description: 'Menu de comandos para membros',
  commands: ['menumemb', 'menumembro'],
  usage: '{prefix}menumemb',
  handle: async ({ reply, prefix, settings, registry, pushName, message }) => {
    await reply(renderMenu({
      botName: settings.botName,
      ownerName: settings.ownerName,
      ...menuDetails({ pushName, message }),
      prefix,
      sections: commandSections(registry, 'member', prefix)
    }));
  }
};
