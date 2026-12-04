import { downloadMediaFromMessage } from '../../utils/media.js';
import { removeImage, saveImage } from '../../utils/images.js';

export default {
  name: 'fotomenu',
  description: 'Define a imagem que aparece no menu',
  commands: ['fotomenu', 'menufoto'],
  usage: '{prefix}fotomenu [imagem]',
  handle: async ({ message, reply, args }) => {
    if ((args[0] || '').toLowerCase() === 'off') {
      await removeImage('menu');
      await reply('✅ Imagem do menu removida.');
      return;
    }

    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['image']);
    await saveImage('menu', buffer, mimeType);
    await reply('✅ Imagem do menu salva no armazenamento remoto.');
  }
};
