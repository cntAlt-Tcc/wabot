import { updateSettings } from '../../settings.js';

export default {
  name: 'selfmode',
  description: 'Faz o bot responder aos próprios comandos',
  commands: ['selfmode', 'modoself', 'privado'],
  usage: '{prefix}selfmode [on/off]',
  handle: async ({ reply, args, prefix }) => {
    const option = (args[0] || '').toLowerCase();
    const settings = await updateSettings(current => {
      current.selfMode = option === 'on' ? true : option === 'off' ? false : !current.selfMode;
    });
    await reply(`🤖 Modo self está *${settings.selfMode ? 'ativado' : 'desativado'}*.\nUse *${prefix}selfmode on|off*.`);
  }
};
