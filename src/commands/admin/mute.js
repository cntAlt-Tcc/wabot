import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'mute',
  description: 'Silencia um membro (mensagens dele são apagadas)',
  commands: ['mute', 'mutar'],
  usage: '{prefix}mute @membro',
  groupOnly: true,
  handle: async ({ reply, groupDoc, message, prefix }) => {
    const target = resolveTarget({ message });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}mute @membro*`);
      return;
    }
    await groupDoc.update(doc => { doc.muted[target.number] = true; });
    await reply(`🔇 @${target.number} foi silenciado.`, { mentions: [target.jid] });
  }
};
