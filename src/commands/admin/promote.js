import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'promote',
  description: 'Promove um membro a administrador',
  commands: ['promote', 'promover'],
  usage: '{prefix}promote @membro',
  groupOnly: true,
  handle: async ({ reply, message, socket, jid, prefix, isBotAdmin }) => {
    const target = resolveTarget({ message });
    if (!target) {
      await reply(`❌ Marque a pessoa ou responda a mensagem dela.\nExemplo: *${prefix}promote @membro*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador do grupo para promover membros.');
      return;
    }
    await socket.groupParticipantsUpdate(jid, [target.jid], 'promote');
    await reply(`⭐ @${target.number} agora é administrador.`, { mentions: [target.jid] });
  }
};
