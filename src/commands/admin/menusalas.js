import { menuSalas } from '../../utils/salas-messages.js';
import { sendMenu } from '../../utils/menu-send.js';

export default {
  name: 'menusalas',
  description: 'Menu do sistema de salas Free Fire (Cupula API)',
  commands: ['menusalas', 'menusala'],
  usage: '{prefix}menusalas',
  handle: async ({ send, reply, prefix, message }) => {
    await sendMenu({ send, reply, kind: 'menusalas', caption: menuSalas(prefix), message });
  }
};
