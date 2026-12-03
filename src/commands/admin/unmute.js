import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'unmute',
  description: 'Remove o silêncio de um membro',
  commands: ['unmute', 'desmutar'],
  usage: '{prefix}unmute @membro',
  groupOnly: true,
  handle: async ({ reply, groupDoc, message, prefix }) => {
    const target = resolveTarget({ message });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}unmute @membro*`);
      return;
    }
    await groupDoc.update(doc => { delete doc.muted[target.number]; });
    await reply(`🔊 @${target.number} pode falar novamente.`, { mentions: [target.jid] });
  }
};
