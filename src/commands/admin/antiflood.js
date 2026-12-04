export default {
  name: 'antiflood',
  description: 'Apaga mensagens em excesso de um membro',
  commands: ['antiflood', 'antiflooding'],
  usage: '{prefix}antiflood on|off | limite <n> | tempo <segundos>',
  groupOnly: true,
  handle: async ({ reply, args, groupDoc, prefix }) => {
    const action = (args[0] || '').toLowerCase();
    const current = await groupDoc.read();

    if (action === 'limite' || action === 'tempo') {
      const value = Number(args[1]);
      if (!Number.isInteger(value) || value < 2 || value > 100) {
        await reply(`❌ Informe um número entre 2 e 100.\nExemplo: *${prefix}antiflood limite 5*`);
        return;
      }
      await groupDoc.update(doc => {
        if (action === 'limite') doc.floodLimit = value;
        else doc.floodSeconds = value;
      });
      await reply(`✅ ${action === 'limite' ? 'Limite' : 'Janela'} ajustado para ${value}.`);
      return;
    }

    if (!['on', 'off'].includes(action)) {
      await reply([
        `🌊 Anti-flood está *${current.antiflood ? 'ativado' : 'desativado'}*.`,
        `📏 Limite: ${current.floodLimit || 5} mensagens em ${current.floodSeconds || 10}s`,
        `Use *${prefix}antiflood on|off*, *limite <n>* ou *tempo <segundos>*.`
      ].join('\n'));
      return;
    }

    const enabled = action === 'on';
    await groupDoc.update(doc => { doc.antiflood = enabled; });
    await reply(`${enabled ? '✅' : '🚫'} Anti-flood ${enabled ? 'ativado' : 'desativado'}.`);
  }
};
