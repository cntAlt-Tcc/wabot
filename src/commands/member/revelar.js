import { downloadViewOnceMedia } from '../../utils/media.js';
import { contextInfo } from '../../utils/message.js';
import logger from '../../logger.js';

const MIME_DEFAULTS = {
  image: 'image/jpeg',
  video: 'video/mp4',
  audio: 'audio/mp4'
};

export default {
  name: 'revelar',
  description: 'Revela uma imagem, vídeo ou áudio de visualização única',
  commands: ['revelar', 'rvisu', 'open'],
  usage: '{prefix}revelar (respondendo a uma mídia de visualização única)',
  handle: async ({ message, send }) => {
    let media;
    try {
      media = await downloadViewOnceMedia(message);
    } catch (error) {
      // Só o formato das mensagens (nomes dos campos), nunca o conteúdo.
      const current = Object.keys(message?.message || {}).join(', ') || 'vazia';
      const quoted = Object.keys(contextInfo(message)?.quotedMessage || {}).join(', ') || 'vazia';
      logger.warn(`revelar: mídia não encontrada (mensagem: ${current}; citação: ${quoted})`);
      throw error;
    }

    const { buffer, type, mimeType, caption } = media;
    const content = { [type]: buffer, mimetype: mimeType || MIME_DEFAULTS[type] };
    if (type !== 'audio') content.caption = caption;
    await send(content, { quoted: message });
  }
};
