export default {
  name: 'antilink',
  description: 'Apaga links enviados por membros',
  commands: ['antilink'],
  usage: '{prefix}antilink [on/off]',
  groupOnly: true,
  handle: async ({ reply, args, groupDoc, prefix }) => {
    const option = (args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(option)) {
      const current = await groupDoc.read();
      await reply(`🔗 Anti-link está *${current.antilink ? 'ativado' : 'desativado'}*.\nUse *${prefix}antilink on* ou *${prefix}antilink off*.`);
      return;
    }
    const enabled = option === 'on';
    await groupDoc.update(doc => { doc.antilink = enabled; });
    await reply(`${enabled ? '✅ Anti-link ativado.' : '🚫 Anti-link desativado.'}`);
  }
};
