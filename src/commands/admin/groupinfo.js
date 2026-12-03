import { formatDuration } from '../../utils/format.js';

export default {
  name: 'groupinfo',
  description: 'Mostra informações do grupo',
  commands: ['groupinfo', 'infogrupo'],
  usage: '{prefix}groupinfo',
  groupOnly: true,
  handle: async ({ reply, groupMetadata, jid }) => {
    if (!groupMetadata) {
      await reply('❌ Não consegui carregar os dados do grupo.');
      return;
    }
    const participants = groupMetadata.participants || [];
    const admins = participants.filter(participant => participant.admin);
    const createdAt = groupMetadata.creation ? new Date(groupMetadata.creation * 1000) : null;
    const age = createdAt ? formatDuration((Date.now() - createdAt.getTime()) / 1000) : '-';

    await reply([
      `📋 *${groupMetadata.subject || 'Grupo'}*`,
      `🆔 ${jid}`,
      `👥 Membros: ${participants.length}`,
      `🛡️ Administradores: ${admins.length}`,
      `📅 Criado há ${age}`,
      groupMetadata.desc ? `📝 ${groupMetadata.desc}` : null
    ].filter(Boolean).join('\n'));
  }
};
