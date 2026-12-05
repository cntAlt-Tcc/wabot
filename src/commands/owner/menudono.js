import { commandSections, menuDetails, renderMenu } from '../../utils/menu.js';
import { sendMenu } from '../../utils/menu-send.js';

export default {
  name: 'menudono',
  description: 'Menu de comandos do dono',
  commands: ['menudono', 'menuowner'],
  usage: '{prefix}menudono',
  handle: async ({ send, reply, prefix, settings, registry, pushName, message }) => {
    const caption = renderMenu({
      botName: settings.botName,
      ...menuDetails({ pushName, message }),
      prefix,
      sections: commandSections(registry, 'owner', prefix)
    });
    await sendMenu({ send, reply, kind: 'menudono', caption, message });
  }
};
