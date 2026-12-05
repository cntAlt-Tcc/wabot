import { mentionOf, participantJids } from '../../utils/mentions.js';
import { jidNumber } from '../../utils/jid.js';

export default {
  name: 'sorteio',
  description: 'Sorteia um membro do grupo',
  commands: ['sorteio', 'sortear'],
  usage: '{prefix}sorteio [tema]',
  groupOnly: true,
  handle: async ({ reply, fullArgs, groupMetadata, socket }) => {
    const botNumbers = new Set([socket.user?.id, socket.user?.lid].filter(Boolean).map(jidNumber));
    const participants = (groupMetadata?.participants || []).filter(participant =>
      participantJids(participant).length &&
      !participantJids(participant).some(jid => botNumbers.has(jidNumber(jid)))
    );
    if (!participants.length) {
      await reply('❌ Não encontrei membros para sortear.');
      return;
    }

    const winner = participants[Math.floor(Math.random() * participants.length)];
    const target = mentionOf(groupMetadata, winner.id || winner);
    const theme = fullArgs.trim();

    await reply([
      '🎲 *SORTEIO*',
      ...(theme ? [`📌 Tema: ${theme}`] : []),
      '',
      `🏆 Vencedor: ${target.text}`
    ].join('\n'), { mentions: [target.jid] });
  }
};
