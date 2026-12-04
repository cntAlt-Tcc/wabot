import { updateSettings } from '../../settings.js';

export default {
  name: 'selfmode',
  description: 'Faz o bot responder aos próprios comandos',
  commands: ['selfmode', 'modoself', 'privado', 'botoff', 'boton'],
  usage: '{prefix}selfmode [on/off]',
  handle: async ({ reply, args, commandAlias, prefix }) => {
    const fromAlias = commandAlias === 'botoff' ? 'on' : commandAlias === 'boton' ? 'off' : '';
    const option = (args[0] || fromAlias).toLowerCase();
    const settings = await updateSettings(current => {
      current.selfMode = option === 'on' ? true : option === 'off' ? false : !current.selfMode;
    });
    await reply(`🤖 Modo self está *${settings.selfMode ? 'ativado' : 'desativado'}*.\nUse *${prefix}selfmode on|off*.`);
  }
};
