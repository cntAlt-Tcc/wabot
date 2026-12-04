import { downloadViewOnceMedia } from '../../utils/media.js';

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
    const { buffer, type, mimeType, caption } = await downloadViewOnceMedia(message);
    const content = { [type]: buffer, mimetype: mimeType || MIME_DEFAULTS[type] };
    if (type !== 'audio') content.caption = caption;
    await send(content, { quoted: message });
  }
};
