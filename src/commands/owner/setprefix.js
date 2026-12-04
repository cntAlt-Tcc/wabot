import { updateSettings } from '../../settings.js';

export default {
  name: 'setprefix',
  description: 'Troca o prefixo dos comandos',
  commands: ['setprefix', 'prefixo'],
  usage: '{prefix}setprefix [prefixo]',
  handle: async ({ reply, args, prefix }) => {
    const newPrefix = args[0];
    if (!newPrefix || newPrefix.length > 3) {
      await reply(`❌ Informe um prefixo de até 3 caracteres.\nExemplo: *${prefix}setprefix !*`);
      return;
    }
    const settings = await updateSettings(current => { current.prefix = newPrefix; });
    await reply(`✅ Prefixo alterado para *${settings.prefix}*`);
  }
};
