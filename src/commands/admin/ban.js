import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'ban',
  description: 'Remove um membro do grupo',
  commands: ['ban', 'remover'],
  usage: '{prefix}ban [user]',
  groupOnly: true,
  handle: async ({ reply, message, socket, jid, prefix, isBotAdmin, groupMetadata }) => {
    const target = resolveTarget({ message, groupMetadata });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}ban @membro*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador do grupo para remover membros.');
      return;
    }
    const participant = groupMetadata?.participants?.find(item => item.id === target.jid);
    if (participant?.admin) {
      await reply('❌ Não posso remover um administrador. Rebaixe ele antes com o demote.');
      return;
    }
    if (target.jid === socket.user?.id) {
      await reply('❌ Eu não vou me remover do grupo.');
      return;
    }
    await socket.groupParticipantsUpdate(jid, [target.jid], 'remove');
    await reply(`🚪 @${target.mentionNumber} foi removido do grupo.`, { mentions: [target.mention] });
  }
};
