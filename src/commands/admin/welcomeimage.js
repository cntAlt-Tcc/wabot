import { downloadMediaFromMessage } from '../../utils/media.js';
import { removeGroupImage, saveGroupImage } from '../../utils/group-images.js';

export default {
  name: 'welcomeimage',
  description: 'Define a imagem de boas-vindas deste grupo',
  commands: ['wcfoto', 'fotobv', 'welcomeimg'],
  usage: '{prefix}wcfoto [imagem]',
  groupOnly: true,
  slow: true,
  handle: async ({ message, reply, args, jid, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem configurar essa imagem.');
      return;
    }

    if ((args[0] || '').toLowerCase() === 'off') {
      await removeGroupImage(jid, 'welcome');
      await reply('✅ Imagem de boas-vindas removida.');
      return;
    }

    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['image']);
    await saveGroupImage(jid, 'welcome', buffer, mimeType);
    await reply('✅ Imagem de boas-vindas deste grupo salva no armazenamento remoto.');
  }
};
