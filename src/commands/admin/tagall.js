import { mentionOf } from '../../utils/mentions.js';

export default {
  name: 'tagall',
  description: 'Menciona todos os membros do grupo',
  commands: ['tagall', 'todos'],
  usage: '{prefix}tagall [texto]',
  groupOnly: true,
  handle: async ({ reply, groupMetadata, fullArgs }) => {
    const participants = groupMetadata?.participants || [];
    if (!participants.length) {
      await reply('❌ Não consegui carregar a lista de membros.');
      return;
    }
    const targets = participants.map(participant => mentionOf(groupMetadata, participant.id || participant));
    const header = fullArgs.trim() ? `📢 ${fullArgs.trim()}` : '📢 Atenção, pessoal!';
    await reply(`${header}\n\n${targets.map(target => target.text).join(' ')}`, {
      mentions: targets.flatMap(target => target.jids)
    });
  }
};
