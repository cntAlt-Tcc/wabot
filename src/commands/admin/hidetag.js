import { mentionJidsFor } from '../../utils/mentions.js';

export default {
  name: 'hidetag',
  description: 'Menciona todos os membros sem exibir a lista de menções',
  commands: ['hidetag', 'marcar'],
  usage: '{prefix}hidetag [texto]',
  groupOnly: true,
  handle: async ({ reply, groupMetadata, fullArgs }) => {
    const participants = groupMetadata?.participants || [];
    if (!participants.length) {
      await reply('❌ Não consegui carregar a lista de membros.');
      return;
    }

    await reply(fullArgs.trim() || '📢 Atenção, pessoal!', {
      mentions: participants.map(participant => mentionJidsFor(groupMetadata, participant.id || participant)[0]).filter(Boolean)
    });
  }
};
