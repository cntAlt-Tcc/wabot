import { downloadMediaFromMessage } from '../../utils/media.js';
import { saveGroupImage } from '../../utils/group-images.js';

export default {
  name: 'welcomeimage',
  description: 'Configura a imagem de boas-vindas deste grupo',
  commands: ['fotobv', 'welcomeimg'],
  usage: '{prefix}fotobv (enviando ou respondendo a uma imagem)',
  groupOnly: true,
  handle: async ({ message, reply, jid, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem configurar essa imagem.');
      return;
    }
    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['image']);
    await saveGroupImage(jid, 'welcome', buffer, mimeType);
    await reply('✅ Imagem de boas-vindas deste grupo salva no armazenamento remoto.');
  }
};
