import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'demote',
  description: 'Remove o cargo de administrador de um membro',
  commands: ['demote', 'rebaixar'],
  usage: '{prefix}demote [user]',
  groupOnly: true,
  handle: async ({ reply, message, groupMetadata, socket, jid, prefix, isBotAdmin }) => {
    const target = resolveTarget({ message, groupMetadata });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}demote @membro*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador do grupo para rebaixar membros.');
      return;
    }
    await socket.groupParticipantsUpdate(jid, [target.jid], 'demote');
    await reply(`⬇️ @${target.mentionNumber} não é mais administrador.`, { mentions: [target.mention] });
  }
};
