export default {
  name: 'link',
  description: 'Mostra o convite do grupo',
  commands: ['link', 'linkgrupo'],
  usage: '{prefix}link',
  groupOnly: true,
  handle: async ({ reply, socket, jid, isBotAdmin }) => {
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para consultar o convite do grupo.');
      return;
    }
    const code = await socket.groupInviteCode(jid);
    await reply(`🔗 Convite do grupo:\nhttps://chat.whatsapp.com/${code}`);
  }
};
