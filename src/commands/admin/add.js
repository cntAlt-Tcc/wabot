import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'add',
  description: 'Adiciona um número ao grupo',
  commands: ['add', 'adicionar'],
  usage: '{prefix}add 5511999999999 ou marque alguém',
  groupOnly: true,
  handle: async ({ reply, args, message, socket, jid, isBotAdmin, prefix }) => {
    const mentioned = resolveTarget({ message });
    const number = mentioned?.number || String(args[0] || '').replace(/\D/g, '');
    if (!number || number.length < 8 || number.length > 15) {
      await reply(`❌ Informe um número com código do país ou marque alguém.\nExemplo: *${prefix}add 5511999999999*`);
      return;
    }
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para adicionar membros.');
      return;
    }

    const targetJid = mentioned?.jid || `${number}@s.whatsapp.net`;
    if (targetJid === socket.user?.id || number === String(socket.user?.id || '').split('@')[0].split(':')[0]) {
      await reply('❌ Não posso adicionar o próprio bot ao grupo.');
      return;
    }

    const [result] = await socket.groupParticipantsUpdate(jid, [targetJid], 'add');
    if (!result || result.status !== '200') {
      throw new Error(`O WhatsApp não adicionou esse número (status ${result?.status || 'desconhecido'}).`);
    }
    await reply(`✅ @${number} foi adicionado ao grupo.`, { mentions: [result.jid || targetJid] });
  }
};
