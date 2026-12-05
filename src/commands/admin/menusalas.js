import { menuSalas } from '../../utils/salas-messages.js';

export default {
  name: 'menusalas',
  description: 'Menu do sistema de salas Free Fire (Cupula API)',
  commands: ['menusalas', 'menusala'],
  usage: '{prefix}menusalas',
  handle: async ({ reply, prefix }) => {
    await reply(menuSalas(prefix));
  }
};
