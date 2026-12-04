import { downloadMediaFromMessage } from '../../utils/media.js';
import { saveGroupImage } from '../../utils/group-images.js';

export default {
  name: 'leaveimage',
  description: 'Configura a imagem de saída deste grupo',
  commands: ['fotosaiu', 'fotosaida', 'exitimg'],
  usage: '{prefix}fotosaiu (enviando ou respondendo a uma imagem)',
  groupOnly: true,
  handle: async ({ message, reply, jid, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem configurar essa imagem.');
      return;
    }
    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['image']);
    await saveGroupImage(jid, 'leave', buffer, mimeType);
    await reply('✅ Imagem de saída deste grupo salva no armazenamento remoto.');
  }
};
