import { createFlippedSticker, downloadMediaFromMessage } from '../../utils/media.js';

export default {
  name: 'flipsticker',
  description: 'Espelha uma imagem ou figurinha e envia como figurinha',
  commands: ['flipsticker', 'figu_flip'],
  usage: '{prefix}figu_flip (enviando ou respondendo a uma imagem/figurinha)',
  handle: async ({ message, send }) => {
    const { buffer } = await downloadMediaFromMessage(message, ['image', 'sticker']);
    const sticker = await createFlippedSticker(buffer);
    await send({ sticker }, { quoted: message });
  }
};
