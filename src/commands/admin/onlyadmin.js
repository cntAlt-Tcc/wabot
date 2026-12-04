export default {
  name: 'onlyadmin',
  description: 'Só administradores podem enviar mensagens',
  commands: ['onlyadmin', 'soadm'],
  usage: '{prefix}onlyadmin [on/off]',
  groupOnly: true,
  handle: async ({ reply, args, groupDoc, prefix, socket, jid, isBotAdmin }) => {
    const option = (args[0] || '').toLowerCase();
    if (!['on', 'off'].includes(option)) {
      const current = await groupDoc.read();
      await reply(`🛡️ Modo somente admins está *${current.onlyAdmins ? 'ativado' : 'desativado'}*.\nUse *${prefix}onlyadmin on* ou *${prefix}onlyadmin off*.`);
      return;
    }

    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador do grupo para mudar essa configuração.');
      return;
    }

    const enabled = option === 'on';
    try {
      await socket.groupSettingUpdate(jid, enabled ? 'announcement' : 'not_announcement');
    } catch (error) {
      // O WhatsApp recusa quando o grupo já está nesse estado; a flag local ainda vale.
      if (!/already/i.test(error.message)) throw error;
    }
    await groupDoc.update(doc => { doc.onlyAdmins = enabled; });
    await reply(enabled ? '✅ Somente administradores podem falar.' : '🔓 Todos podem falar novamente.');
  }
};
