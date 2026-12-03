import { renderMenu, commandItems } from '../../utils/menu.js';

export default {
  name: 'menuadm',
  description: 'Menu de comandos de administração',
  commands: ['menuadm', 'menuadmin'],
  usage: '{prefix}menuadm',
  handle: async ({ reply, prefix, settings, registry, pushName }) => {
    await reply(renderMenu({
      botName: settings.botName,
      userName: pushName || 'Usuário',
      sections: [
        { title: 'ADMINISTRAÇÃO', items: commandItems(registry, 'admin', prefix) },
        { title: 'ATALHOS', items: [`${prefix}menu`, `${prefix}menumemb`, `${prefix}menudono`] }
      ]
    }));
  }
};
