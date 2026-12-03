import logger from '../../logger.js';

export default {
  name: 'logs',
  description: 'Envia as últimas linhas do log do bot',
  commands: ['logs', 'log'],
  usage: '{prefix}logs [quantidade]',
  handle: async ({ reply, args }) => {
    const count = Math.min(Math.max(Number(args[0]) || 25, 1), 100);
    const lines = logger.history(count).map(line => {
      const time = new Date(line.at).toISOString().slice(11, 19);
      return `${time} [${line.level}] ${line.message}`;
    });
    await reply(lines.length ? `📜 *Últimos ${lines.length} logs*\n\`\`\`${lines.join('\n')}\`\`\`` : '📜 Nenhum log ainda.');
  }
};
