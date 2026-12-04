import { updateSettings } from '../../settings.js';
import { resolveTarget } from '../../utils/target.js';
import { isLidJid } from '../../utils/jid.js';

export default {
  name: 'addowner',
  description: 'Autoriza um número a usar comandos de dono',
  commands: ['addowner', 'addono', 'novo_dono', 'setdono'],
  usage: '{prefix}addowner @membro | {prefix}addowner 5511999999999',
  handle: async ({ reply, message, args, prefix }) => {
    const target = resolveTarget({ message });
    const number = target?.number || String(args[0] || '').replace(/\D/g, '');
    if (!number || number.length < 10) {
      await reply(`❌ Marque a pessoa ou informe o número.\nExemplo: *${prefix}addowner 5511999999999*`);
      return;
    }

    // Menções podem vir como @lid; o dono é reconhecido pelos dois formatos.
    const useLid = target ? isLidJid(target.jid) : false;
    const settings = await updateSettings(current => {
      const list = useLid ? current.ownerLids : current.ownerNumbers;
      if (!list.includes(number)) list.push(number);
    });

    await reply(`👑 ${number} agora é dono do bot.\nDonos: ${settings.ownerNumbers.join(', ') || 'nenhum'}`);
  }
};
