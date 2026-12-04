export default {
  name: 'poststatus',
  description: 'Posta um texto no seu status do WhatsApp',
  commands: ['poststatus', 'postar_status', 'postarstatus'],
  usage: '{prefix}postar_status [texto]',
  handle: async ({ reply, fullArgs, socket, prefix }) => {
    const text = fullArgs.trim();
    if (!text) {
      await reply(`❌ Escreva o texto do status.\nExemplo: *${prefix}postar_status Bom dia!*`);
      return;
    }

    await socket.sendMessage('status@broadcast', {
      text,
      backgroundColor: '#0a1014',
      font: 3
    });
    await reply('✅ Status publicado.');
  }
};
