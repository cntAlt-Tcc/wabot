import { downloadMediaFromMessage } from '../../utils/media.js';
import { removeGroupImage, saveGroupImage } from '../../utils/group-images.js';

export default {
  name: 'leaveimage',
  description: 'Define a imagem de saída deste grupo',
  commands: ['fotosaiu', 'fotosaida', 'exitimg'],
  usage: '{prefix}fotosaiu [imagem]',
  groupOnly: true,
  slow: true,
  handle: async ({ message, reply, args, jid, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem configurar essa imagem.');
      return;
    }

    if ((args[0] || '').toLowerCase() === 'off') {
      await removeGroupImage(jid, 'leave');
      await reply('✅ Imagem de saída removida.');
      return;
    }

    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['image']);
    await saveGroupImage(jid, 'leave', buffer, mimeType);
    await reply('✅ Imagem de saída deste grupo salva no armazenamento remoto.');
  }
};
