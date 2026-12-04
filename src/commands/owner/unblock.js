import { resolveTarget } from '../../utils/target.js';

export default {
  name: 'unblock',
  description: 'Desbloqueia um contato na conta do bot',
  commands: ['unblock', 'desbloquear'],
  usage: '{prefix}unblock @contato ou {prefix}unblock 5511999999999',
  handle: async ({ reply, args, message, socket }) => {
    const target = resolveTarget({ message });
    const number = String(args[0] || '').replace(/\D/g, '');
    const targetJid = target?.jid || (number.length >= 8 && number.length <= 15 ? `${number}@s.whatsapp.net` : null);
    if (!targetJid) {
      await reply('❌ Marque ou responda a um contato, ou informe o número com código do país.');
      return;
    }
    await socket.updateBlockStatus(targetJid, 'unblock');
    await reply('✅ Contato desbloqueado na conta do bot.');
  }
};
