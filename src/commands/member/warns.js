import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'warns',
  description: 'Consulta advertências de um membro neste grupo',
  commands: ['warns', 'advertencias'],
  usage: '{prefix}warns [user]',
  groupOnly: true,
  handle: async ({ reply, message, groupMetadata, groupDoc, sender }) => {
    const target = resolveTarget({ message, groupMetadata }) || sender;
    // A contagem fica na chave do identificador cru; o texto mostra o telefone.
    const key = target?.number;
    if (!key) {
      await reply('❌ Não consegui identificar o membro.');
      return;
    }

    const doc = await groupDoc.read();
    const value = doc.warnings?.[key];
    const count = typeof value === 'number' ? value : value?.count || 0;
    const mentions = target.mentions || [target.mention || target.jid].filter(Boolean);
    const number = target.mentionNumber || key;
    await reply(`⚠️ @${number} tem *${count}* advertência(s) neste grupo.`, { mentions });
  }
};
