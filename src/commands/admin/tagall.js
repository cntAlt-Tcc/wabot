export default {
  name: 'tagall',
  description: 'Menciona todos os membros do grupo',
  commands: ['tagall', 'todos'],
  usage: '{prefix}tagall [mensagem]',
  groupOnly: true,
  handle: async ({ reply, groupMetadata, fullArgs }) => {
    const participants = groupMetadata?.participants || [];
    if (!participants.length) {
      await reply('❌ Não consegui carregar a lista de membros.');
      return;
    }
    const mentions = participants.map(participant => participant.id);
    const header = fullArgs.trim() ? `📢 ${fullArgs.trim()}` : '📢 Atenção, pessoal!';
    await reply(`${header}\n\n${mentions.map(jid => `@${jid.split('@')[0]}`).join(' ')}`, { mentions });
  }
};
