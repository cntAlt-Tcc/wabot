import { createSticker, downloadMediaFromMessage } from '../../utils/media.js';

export default {
  name: 'sticker',
  description: 'Cria uma figurinha a partir de uma imagem',
  commands: ['sticker', 's', 'figurinha', 'fig', 'roubar'],
  usage: '{prefix}sticker (enviando ou respondendo a uma imagem)',
  handle: async ({ message, send }) => {
    const { buffer } = await downloadMediaFromMessage(message, ['image', 'sticker']);
    const sticker = await createSticker(buffer);
    await send({ sticker }, { quoted: message });
  }
};
