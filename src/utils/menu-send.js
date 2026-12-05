import { getImage } from './images.js';

/** Manda o menu com a imagem configurada para ele; sem imagem, texto puro. */
export async function sendMenu({ send, reply, kind, caption, message }) {
  const image = await getImage(kind).catch(() => null);
  if (image) {
    await send({ image: image.buffer, mimetype: image.mimeType, caption }, { quoted: message });
    return;
  }
  await reply(caption);
}

export default { sendMenu };
