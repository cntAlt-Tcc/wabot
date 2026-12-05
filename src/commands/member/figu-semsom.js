import { runSticker } from './sticker.js';

export default {
  name: 'figu-semsom',
  description: 'Cria figurinha sem som a partir de um vídeo (mesmo que o vídeo tenha áudio)',
  commands: ['figu-semsom', 'figusemsom', 'figu_semsom', 'figsemsom', 'figusem'],
  usage: '{prefix}figu-semsom [vídeo]',
  slow: true,
  handle: async context => runSticker({ ...context, forceSilent: true })
};
