import { createMeme, downloadMediaFromMessage } from '../../utils/media.js';

export default {
  name: 'smeme',
  description: 'Adiciona legendas a uma imagem para criar um meme',
  commands: ['smeme', 'meme'],
  usage: '{prefix}smeme texto de cima | texto de baixo (respondendo a uma imagem)',
  handle: async ({ message, fullArgs, prefix, reply, send }) => {
    const [topText = '', bottomText = ''] = fullArgs.split('|').map(text => text.trim());
    if ((!topText && !bottomText) || topText.length > 80 || bottomText.length > 80) {
      await reply(`❌ Informe uma ou duas legendas de até 80 caracteres.\nExemplo: *${prefix}smeme EU | QUANDO CHEGA SEXTA*`);
      return;
    }
    const { buffer } = await downloadMediaFromMessage(message, ['image']);
    const meme = await createMeme(buffer, topText, bottomText);
    await send({ image: meme, mimetype: 'image/jpeg' }, { quoted: message });
  }
};
