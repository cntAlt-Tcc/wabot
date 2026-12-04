export default {
  name: 'groupmode',
  description: 'Define se todos ou apenas administradores podem falar',
  commands: ['groupmode', 'modogrupo', 'grupo', 'fechar_time', 'abrir_time'],
  usage: '{prefix}groupmode [abrir/fechar]',
  groupOnly: true,
  handle: async ({ reply, args, commandAlias, groupDoc, socket, jid, isBotAdmin, prefix }) => {
    const mode = commandAlias === 'fechar_time' ? 'fechar'
      : commandAlias === 'abrir_time' ? 'abrir'
        : (args[0] || '').toLowerCase();
    if (!['abrir', 'fechar', 'open', 'close'].includes(mode)) {
      const current = await groupDoc.read();
      await reply(`🔒 Grupo está *${current.onlyAdmins ? 'fechado' : 'aberto'}* para mensagens.\nUse *${prefix}groupmode abrir* ou *${prefix}groupmode fechar*.`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para alterar quem pode enviar mensagens.');
      return;
    }

    const closed = mode === 'fechar' || mode === 'close';
    const current = await groupDoc.read();
    if (Boolean(current.onlyAdmins) === closed) {
      await reply(closed ? '🔒 O grupo já está fechado.' : '🔓 O grupo já está aberto.');
      return;
    }
    await socket.groupSettingUpdate(jid, closed ? 'announcement' : 'not_announcement');
    await groupDoc.update(doc => { doc.onlyAdmins = closed; });
    await reply(closed ? '🔒 Grupo fechado: somente administradores podem falar.' : '🔓 Grupo aberto: todos podem falar.');
  }
};
