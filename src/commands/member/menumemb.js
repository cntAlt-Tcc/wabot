import { renderMenu, commandItems } from '../../utils/menu.js';

export default {
  name: 'menumemb',
  description: 'Menu de comandos para membros',
  commands: ['menumemb', 'menumembro'],
  usage: '{prefix}menumemb',
  handle: async ({ reply, prefix, settings, registry, pushName }) => {
    await reply(renderMenu({
      botName: settings.botName,
      userName: pushName || 'Usuário',
      sections: [
        { title: 'INFORMAÇÕES', items: commandItems(registry, 'member', prefix) },
        { title: 'ATALHOS', items: [`${prefix}menu`, `${prefix}menuadm`, `${prefix}menudono`] }
      ]
    }));
  }
};
