import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'promote',
  description: 'Promove um membro a administrador',
  commands: ['promote', 'promover'],
  usage: '{prefix}promote [user]',
  groupOnly: true,
  handle: async ({ reply, message, groupMetadata, socket, jid, prefix, isBotAdmin }) => {
    const target = resolveTarget({ message, groupMetadata });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}promote @membro*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador do grupo para promover membros.');
      return;
    }
    await socket.groupParticipantsUpdate(jid, [target.jid], 'promote');
    await reply(`⭐ @${target.mentionNumber} agora é administrador.`, { mentions: [target.mention] });
  }
};
