function number(jid) {
  return String(jid || '').split('@')[0].split(':')[0];
}

export default {
  name: 'sorteio',
  description: 'Sorteia um membro do grupo',
  commands: ['sorteio', 'sortear'],
  usage: '{prefix}sorteio [tema]',
  groupOnly: true,
  handle: async ({ reply, fullArgs, groupMetadata, socket }) => {
    const botNumber = number(socket.user?.id);
    const participants = (groupMetadata?.participants || [])
      .map(participant => participant.id)
      .filter(jid => jid && number(jid) !== botNumber);
    if (!participants.length) {
      await reply('❌ Não encontrei membros para sortear.');
      return;
    }

    const winner = participants[Math.floor(Math.random() * participants.length)];
    const theme = fullArgs.trim();

    await reply([
      '🎲 *SORTEIO*',
      ...(theme ? [`📌 Tema: ${theme}`] : []),
      '',
      `🏆 Vencedor: @${number(winner)}`
    ].join('\n'), { mentions: [winner] });
  }
};
