import { removeGroupImage } from '../../utils/group-images.js';

export default {
  name: 'removewelcomeimage',
  description: 'Remove a imagem de boas-vindas configurada neste grupo',
  commands: ['rmfotobv', 'removerfotobv', 'rmwelcomeimg'],
  usage: '{prefix}rmfotobv',
  groupOnly: true,
  handle: async ({ reply, jid, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem remover essa imagem.');
      return;
    }
    await removeGroupImage(jid, 'welcome');
    await reply('✅ Imagem de boas-vindas deste grupo removida. A imagem padrão global será usada, se estiver configurada.');
  }
};
