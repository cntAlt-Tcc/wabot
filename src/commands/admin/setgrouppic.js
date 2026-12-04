import { downloadMediaFromMessage, normalizeProfilePhoto } from '../../utils/media.js';

export default {
  name: 'setgrouppic',
  description: 'Altera a foto do grupo usando uma imagem',
  commands: ['setgrouppic', 'fotogrupo', 'foto_grupo'],
  usage: '{prefix}setgrouppic (enviando ou respondendo a uma imagem)',
  groupOnly: true,
  handle: async ({ message, reply, socket, jid, isBotAdmin }) => {
    if (!isBotAdmin) {
      await reply('❌ Preciso ser administrador para alterar a foto do grupo.');
      return;
    }
    const { buffer } = await downloadMediaFromMessage(message, ['image']);
    const photo = await normalizeProfilePhoto(buffer);
    await socket.updateProfilePicture(jid, photo);
    await reply('✅ Foto do grupo atualizada.');
  }
};
