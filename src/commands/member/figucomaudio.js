import { downloadMediaFromMessage } from '../../utils/media.js';
import { contextInfo } from '../../utils/message.js';

const MAX_SECONDS = 180;

function videoOf(content) {
  return content?.videoMessage || null;
}

export default {
  name: 'figucomaudio',
  description: 'Cria uma figurinha com áudio a partir de um vídeo de até 3 minutos',
  commands: ['figucomaudio', 'stickercomaudio', 'somaudio', 'sa'],
  usage: '{prefix}figucomaudio [vídeo]',
  handle: async ({ message, send, reply }) => {
    const video = videoOf(message?.message) || videoOf(contextInfo(message)?.quotedMessage);
    if (!video) {
      await reply('❌ Envie um vídeo ou responda a um vídeo com o comando.');
      return;
    }

    const seconds = Number(video.seconds || 0);
    if (!seconds) {
      await reply('❌ Não consegui identificar a duração do vídeo.');
      return;
    }
    if (seconds > MAX_SECONDS) {
      await reply('❌ O vídeo passa de 3 minutos.');
      return;
    }

    const { buffer, mimeType } = await downloadMediaFromMessage(message, ['video']);
    await reply('⏳ Criando figurinha com áudio...');
    await send({ video: buffer, mimetype: mimeType || 'video/mp4', ptv: true }, { quoted: message });
  }
};
