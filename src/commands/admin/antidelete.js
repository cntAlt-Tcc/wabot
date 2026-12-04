export default {
  name: 'antidelete',
  description: 'Reenvia mensagens apagadas no grupo',
  commands: ['antidelete', 'x9', 'antiapagar'],
  usage: '{prefix}antidelete [on/off]',
  groupOnly: true,
  handle: async ({ reply, args, groupDoc, prefix }) => {
    const option = (args[0] || '').toLowerCase();
    const current = await groupDoc.read();

    if (!['on', 'off'].includes(option)) {
      await reply(`🚫 Anti-apagar está *${current.antidelete ? 'ativado' : 'desativado'}*.\nUse *${prefix}antidelete on* ou *off*.`);
      return;
    }

    const enabled = option === 'on';
    await groupDoc.update(doc => { doc.antidelete = enabled; });
    await reply(`${enabled ? '✅' : '🚫'} Anti-apagar ${enabled ? 'ativado' : 'desativado'}.`);
  }
};
