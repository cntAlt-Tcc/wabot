export default {
  name: 'id',
  description: 'Mostra seu número, LID e o ID do grupo',
  commands: ['id', 'meu-id', 'meuid'],
  usage: '{prefix}id',
  handle: async ({ reply, sender, jid, isGroup, isAdmin, isOwner }) => {
    const lines = [
      `🆔 *Seus identificadores*`,
      `📱 Número: ${sender.phones.join(', ') || sender.number || '-'}`,
      `🔗 LID: ${sender.lids.join(', ') || '-'}`,
      `👤 JID: ${sender.jid}`,
      `💬 Conversa: ${jid}`
    ];
    if (isGroup) {
      lines.push(`🛡️ Administrador do grupo: ${isAdmin ? 'sim' : 'não'}`);
    }
    lines.push(`👑 Dono do bot: ${isOwner ? 'sim' : 'não'}`);
    await reply(lines.join('\n'));
  }
};
