import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'warns',
  description: 'Consulta advertências de um membro neste grupo',
  commands: ['warns', 'advertencias'],
  usage: '{prefix}warns [@membro]',
  groupOnly: true,
  handle: async ({ reply, message, groupDoc, sender }) => {
    const target = resolveTarget({ message });
    const number = target?.number || sender.number;
    if (!number) {
      await reply('❌ Não consegui identificar o membro.');
      return;
    }

    const doc = await groupDoc.read();
    const value = doc.warnings?.[number];
    const count = typeof value === 'number' ? value : value?.count || 0;
    const jid = target?.jid || sender.jid;
    const mentions = jid ? [jid] : [];
    await reply(`⚠️ @${number} tem *${count}* advertência(s) neste grupo.`, { mentions });
  }
};
