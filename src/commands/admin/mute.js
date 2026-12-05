import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'mute',
  description: 'Silencia um membro (mensagens dele são apagadas)',
  commands: ['mute', 'mutar'],
  usage: '{prefix}mute [user]',
  groupOnly: true,
  handle: async ({ reply, groupDoc, message, groupMetadata, prefix }) => {
    const target = resolveTarget({ message, groupMetadata });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}mute @membro*`);
      return;
    }
    await groupDoc.update(doc => { doc.muted[target.number] = true; });
    await reply(`🔇 @${target.mentionNumber} foi silenciado.`, { mentions: [target.mention] });
  }
};
