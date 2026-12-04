import { convertStickerToImage, downloadMediaFromMessage } from '../../utils/media.js';

export default {
  name: 'toimage',
  description: 'Converte uma figurinha em imagem PNG',
  commands: ['toimage', 'figuraparaimagem'],
  usage: '{prefix}toimage (respondendo a uma figurinha)',
  handle: async ({ message, send }) => {
    const { buffer } = await downloadMediaFromMessage(message, ['sticker']);
    const image = await convertStickerToImage(buffer);
    await send({ image, mimetype: 'image/png' }, { quoted: message });
  }
};
