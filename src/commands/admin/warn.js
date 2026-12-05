import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'warn',
  description: 'Registra uma advertência para um membro do grupo',
  commands: ['warn', 'advertir'],
  usage: '{prefix}warn [user]',
  groupOnly: true,
  handle: async ({ reply, message, groupMetadata, groupDoc, prefix }) => {
    const target = resolveTarget({ message, groupMetadata });
    if (!target?.number) {
      await reply(`❌ Marque a pessoa ou responda a uma mensagem dela.\nExemplo: *${prefix}warn @membro*`);
      return;
    }

    let count = 0;
    await groupDoc.update(doc => {
      doc.warnings ||= {};
      const previous = doc.warnings[target.number];
      count = (typeof previous === 'number' ? previous : previous?.count || 0) + 1;
      doc.warnings[target.number] = { count, updatedAt: new Date().toISOString() };
    });
    await reply(`⚠️ @${target.mentionNumber} recebeu uma advertência. Total neste grupo: *${count}*.`, {
      mentions: [target.mention]
    });
  }
};
