import { contextInfo } from '../../utils/message.js';

export default {
  name: 'delete',
  description: 'Apaga a mensagem que você respondeu',
  commands: ['delete', 'del', 'apagar'],
  usage: '{prefix}delete (respondendo uma mensagem)',
  groupOnly: true,
  handle: async ({ reply, message, socket, jid, prefix }) => {
    const info = contextInfo(message);
    if (!info.stanzaId) {
      await reply(`❌ Responda a mensagem que deseja apagar.\nExemplo: *${prefix}delete*`);
      return;
    }
    const base = { remoteJid: jid, id: info.stanzaId, participant: info.participant };
    // Não há como saber pelo contexto se a mensagem citada é do bot; tenta os dois lados.
    try {
      await socket.sendMessage(jid, { delete: { ...base, fromMe: false } });
    } catch {
      await socket.sendMessage(jid, { delete: { ...base, fromMe: true } });
    }
    await reply('🗑️ Mensagem apagada.');
  }
};
