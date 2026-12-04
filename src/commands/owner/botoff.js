import { updateSettings } from '../../settings.js';

export default {
  name: 'botoff',
  description: 'Desliga o bot: só donos continuam usando os comandos',
  commands: ['botoff', 'desligar'],
  usage: '{prefix}botoff',
  handle: async ({ reply, prefix }) => {
    await updateSettings(current => { current.botEnabled = false; });
    await reply(`🔴 Bot *desligado*. A partir de agora só os donos usam comandos.\nUse *${prefix}boton* para ligar.`);
  }
};
