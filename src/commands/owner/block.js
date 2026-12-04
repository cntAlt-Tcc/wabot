import { resolveTarget } from '../../utils/target.js';

function targetJidFrom(args, message) {
  const target = resolveTarget({ message });
  if (target) return target.jid;
  const number = String(args[0] || '').replace(/\D/g, '');
  if (number.length < 8 || number.length > 15) return null;
  return `${number}@s.whatsapp.net`;
}

function isSelf(targetJid, socket) {
  const normalize = jid => String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
  return normalize(targetJid) && normalize(targetJid) === normalize(socket.user?.id);
}

export default {
  name: 'block',
  description: 'Bloqueia um contato na conta do bot',
  commands: ['block', 'bloquear'],
  usage: '{prefix}block @contato ou {prefix}block 5511999999999',
  handle: async ({ reply, args, message, socket }) => {
    const targetJid = targetJidFrom(args, message);
    if (!targetJid) {
      await reply('❌ Marque ou responda a um contato, ou informe o número com código do país.');
      return;
    }
    if (isSelf(targetJid, socket)) {
      await reply('❌ O bot não pode bloquear a própria conta.');
      return;
    }
    await socket.updateBlockStatus(targetJid, 'block');
    await reply('🚫 Contato bloqueado na conta do bot.');
  }
};
