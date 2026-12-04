import { readSettings, updateSettings } from '../../settings.js';

export default {
  name: 'autoread',
  description: 'Ativa ou desativa a confirmação automática de leitura',
  commands: ['autoread', 'autovisualizar'],
  usage: '{prefix}autoread [on/off]',
  handle: async ({ reply, args, prefix }) => {
    const option = (args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(option)) {
      const current = await readSettings();
      await reply(`👁️ Confirmação de leitura está *${current.readMessages ? 'ativada' : 'desativada'}*.\nUse *${prefix}autoread on|off*.`);
      return;
    }
    const enabled = option === 'on';
    await updateSettings(current => { current.readMessages = enabled; });
    await reply(`👁️ Confirmação de leitura ${enabled ? 'ativada' : 'desativada'}.`);
  }
};
