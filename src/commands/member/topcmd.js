import { commandStats } from '../../utils/stats.js';

const MEDALS = ['🥇', '🥈', '🥉'];

export default {
  name: 'topcmd',
  description: 'Ranking dos comandos mais usados',
  commands: ['topcmd', 'topcomandos', 'totalcmd'],
  usage: '{prefix}topcmd',
  handle: async ({ reply, prefix }) => {
    const { total, commands, users } = await commandStats();

    if (!commands.length) {
      await reply(`📊 Nenhum comando registrado ainda.\nUse *${prefix}menu* para começar.`);
      return;
    }

    const top = commands.slice(0, 10).map((entry, index) => {
      const medal = MEDALS[index] || `${index + 1}.`;
      return `${medal} *${prefix}${entry.name}* — ${entry.count}x`;
    });

    const topUsers = users.slice(0, 3).map((user, index) => {
      const medal = MEDALS[index] || `${index + 1}.`;
      return `${medal} ${user.number} — ${user.count}x`;
    });

    await reply([
      '📊 *ESTATÍSTICAS*',
      `🧩 Comandos executados: ${total}`,
      '',
      ...top,
      ...(topUsers.length ? ['', '👥 *MAIS ATIVOS*', ...topUsers] : [])
    ].join('\n'));
  }
};
