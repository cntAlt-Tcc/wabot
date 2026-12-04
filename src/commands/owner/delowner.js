import { updateSettings } from '../../settings.js';
import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'delowner',
  description: 'Remove a autorização de um dono',
  commands: ['delowner', 'removerdono', 'del_dono'],
  usage: '{prefix}delowner @membro | {prefix}delowner 5511999999999',
  handle: async ({ reply, message, args, prefix, sender }) => {
    const target = resolveTarget({ message });
    const number = target?.number || String(args[0] || '').replace(/\D/g, '');
    if (!number) {
      await reply(`❌ Marque a pessoa ou informe o número.\nExemplo: *${prefix}delowner 5511999999999*`);
      return;
    }
    if (sender.phones.includes(number) || sender.lids.includes(number)) {
      await reply('❌ Você não pode remover a si mesmo.');
      return;
    }

    const settings = await updateSettings(current => {
      current.ownerNumbers = current.ownerNumbers.filter(owner => owner !== number);
      current.ownerLids = current.ownerLids.filter(owner => owner !== number);
    });
    await reply(`✅ ${number} não é mais dono.\nDonos: ${settings.ownerNumbers.join(', ') || 'nenhum'}`);
  }
};
