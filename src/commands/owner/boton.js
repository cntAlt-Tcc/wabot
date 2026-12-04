import { updateSettings } from '../../settings.js';

export default {
  name: 'boton',
  description: 'Liga o bot para todos os membros',
  commands: ['boton', 'ligar'],
  usage: '{prefix}boton',
  handle: async ({ reply }) => {
    await updateSettings(current => { current.botEnabled = true; });
    await reply('🟢 Bot *ligado*. Todos os membros podem usar os comandos.');
  }
};
