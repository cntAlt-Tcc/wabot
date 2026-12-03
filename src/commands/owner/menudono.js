import { renderMenu, commandItems } from '../../utils/menu.js';

export default {
  name: 'menudono',
  description: 'Menu de comandos do dono',
  commands: ['menudono', 'menuowner'],
  usage: '{prefix}menudono',
  handle: async ({ reply, prefix, settings, registry, pushName }) => {
    await reply(renderMenu({
      botName: settings.botName,
      userName: pushName || 'Usuário',
      sections: [
        { title: 'DONO', items: commandItems(registry, 'owner', prefix) },
        { title: 'ATALHOS', items: [`${prefix}menu`, `${prefix}menumemb`, `${prefix}menuadm`] }
      ]
    }));
  }
};
