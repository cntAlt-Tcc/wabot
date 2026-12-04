import { updateSettings } from '../../settings.js';

export default {
  name: 'setname',
  description: 'Troca o nome do bot usado nas mensagens',
  commands: ['setname', 'nomebot'],
  usage: '{prefix}setname [nome]',
  handle: async ({ reply, fullArgs, prefix }) => {
    const name = fullArgs.trim();
    if (!name || name.length > 40) {
      await reply(`❌ Informe um nome de até 40 caracteres.\nExemplo: *${prefix}setname Meu Bot*`);
      return;
    }
    const settings = await updateSettings(current => { current.botName = name; });
    await reply(`✅ Nome do bot alterado para *${settings.botName}*`);
  }
};
