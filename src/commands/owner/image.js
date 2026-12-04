import { downloadContentFromMessage } from 'baileys';
import { contextInfo, unwrap } from '../../utils/message.js';
import { removeImage, saveImage } from '../../utils/images.js';

const kinds = new Map([
  ['menu', 'menu'],
  ['welcome', 'welcome'],
  ['boasvindas', 'welcome'],
  ['saida', 'leave'],
  ['leave', 'leave']
]);

async function quotedImageBuffer(message) {
  const quoted = contextInfo(message).quotedMessage;
  const image = unwrap({ message: quoted }).imageMessage;
  if (!image) throw new Error('Responda a uma imagem com o comando.');

  const stream = await downloadContentFromMessage(image, 'image');
  const chunks = [];
  let size = 0;
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > 2 * 1024 * 1024) {
      throw new Error('A imagem deve ter no máximo 2 MB.');
    }
    chunks.push(chunk);
  }
  return { buffer: Buffer.concat(chunks), mimeType: image.mimetype || '' };
}

export default {
  name: 'image',
  description: 'Configura imagens do menu e das mensagens de grupo',
  commands: ['imagem', 'setimage', 'fotomenu'],
  usage: '{prefix}imagem menu|boasvindas|saida (respondendo a uma imagem) ou off',
  handle: async ({ reply, args, message, commandAlias, prefix }) => {
    const first = commandAlias === 'fotomenu' ? 'menu' : (args[0] || '').toLowerCase();
    const kind = kinds.get(first);
    if (!kind) {
      await reply(`❌ Escolha menu, boasvindas ou saida.\nExemplo: responda a uma imagem com *${prefix}imagem menu*.`);
      return;
    }

    const offIndex = commandAlias === 'fotomenu' ? 0 : 1;
    if ((args[offIndex] || '').toLowerCase() === 'off') {
      await removeImage(kind);
      await reply('✅ Imagem removida.');
      return;
    }

    const image = await quotedImageBuffer(message);
    await saveImage(kind, image.buffer, image.mimeType);
    await reply('✅ Imagem salva no armazenamento remoto.');
  }
};
