export default {
  name: 'resetlink',
  description: 'Revoga o convite atual e gera um novo',
  commands: ['resetlink', 'redefinirlink', 'redefinir'],
  usage: '{prefix}resetlink',
  groupOnly: true,
  handle: async ({ reply, socket, jid, isBotAdmin }) => {
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para redefinir o convite.');
      return;
    }
    const code = await socket.groupRevokeInvite(jid);
    if (!code) throw new Error('O WhatsApp não retornou o novo convite.');
    await reply(`🔗 O convite anterior foi revogado.\nhttps://chat.whatsapp.com/${code}`);
  }
};
