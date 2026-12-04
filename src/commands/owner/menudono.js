import { commandSections, menuDetails, renderMenu } from '../../utils/menu.js';

export default {
  name: 'menudono',
  description: 'Menu de comandos do dono',
  commands: ['menudono', 'menuowner'],
  usage: '{prefix}menudono',
  handle: async ({ reply, prefix, settings, registry, pushName, message }) => {
    await reply(renderMenu({
      botName: settings.botName,
      ownerName: settings.ownerName,
      ...menuDetails({ pushName, message }),
      prefix,
      sections: commandSections(registry, 'owner', prefix)
    }));
  }
};
