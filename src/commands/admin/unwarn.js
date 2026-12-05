import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'unwarn',
  description: 'Remove uma advertência de um membro do grupo',
  commands: ['unwarn', 'removeradvertencia'],
  usage: '{prefix}unwarn [user]',
  groupOnly: true,
  handle: async ({ reply, message, groupMetadata, groupDoc, prefix }) => {
    const target = resolveTarget({ message, groupMetadata });
    if (!target?.number) {
      await reply(`❌ Marque a pessoa ou responda a uma mensagem dela.\nExemplo: *${prefix}unwarn @membro*`);
      return;
    }

    let count = 0;
    await groupDoc.update(doc => {
      const previous = doc.warnings?.[target.number];
      count = Math.max(0, (typeof previous === 'number' ? previous : previous?.count || 0) - 1);
      if (count) doc.warnings[target.number] = { count, updatedAt: new Date().toISOString() };
      else if (doc.warnings) delete doc.warnings[target.number];
    });
    await reply(`✅ Advertência removida de @${target.mentionNumber}. Total restante: *${count}*.`, {
      mentions: [target.mention]
    });
  }
};
