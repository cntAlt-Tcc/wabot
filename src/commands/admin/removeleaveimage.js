import { removeGroupImage } from '../../utils/group-images.js';

export default {
  name: 'removeleaveimage',
  description: 'Remove a imagem de saída configurada neste grupo',
  commands: ['rmfotosaiu', 'removerfotosaiu', 'rmexitimg'],
  usage: '{prefix}rmfotosaiu',
  groupOnly: true,
  handle: async ({ reply, jid, isAdmin, isOwner }) => {
    if (!isAdmin && !isOwner) {
      await reply('❌ Somente administradores do grupo podem remover essa imagem.');
      return;
    }
    await removeGroupImage(jid, 'leave');
    await reply('✅ Imagem de saída deste grupo removida. A imagem padrão global será usada, se estiver configurada.');
  }
};
