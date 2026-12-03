import { setAfk, getAfk, clearAfk } from '../../utils/afk.js';

export default {
  name: 'afk',
  description: 'Avisa que você está ausente (e o motivo)',
  commands: ['afk'],
  usage: '{prefix}afk [motivo] | {prefix}afk off',
  handle: async ({ reply, sender, fullArgs, prefix }) => {
    const number = sender.phones[0] || sender.number;
    if (!number) {
      await reply('❌ Não consegui identificar seu número nesta conversa.');
      return;
    }

    if (/^(off|sair|voltar)$/i.test(fullArgs.trim())) {
      const removed = await clearAfk(number);
      await reply(removed ? '✅ Modo ausente desativado.' : 'ℹ️ Você não estava ausente.');
      return;
    }

    const reason = fullArgs.trim() || 'Ausente';
    await setAfk(number, reason);
    const current = await getAfk(number);
    await reply(`💤 Modo ausente ativado.\n📝 Motivo: ${current.reason}\nUse *${prefix}afk off* para desativar.`);
  }
};
