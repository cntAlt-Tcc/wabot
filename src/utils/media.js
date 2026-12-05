import { downloadContentFromMessage } from 'baileys';
import sharp from 'sharp';
import { contextInfo, unwrap } from './message.js';
import { getViewOnceMedia, saveViewOnceMedia } from './view-once-store.js';
import logger from '../logger.js';

export const MAX_MEDIA_INPUT_BYTES = 5 * 1024 * 1024;
export const MAX_STICKER_BYTES = 100 * 1024;
export const MAX_VIEW_ONCE_BYTES = 16 * 1024 * 1024;
const VIEW_ONCE_TYPES = ['image', 'video', 'audio'];
const VIEW_ONCE_WRAPPERS = ['viewOnceMessage', 'viewOnceMessageV2', 'viewOnceMessageV2Extension'];
// A mesma mídia chega embrulhada em camadas diferentes (efêmera, visualização
// única, documento com legenda); só procurar o embrulho externo perde a mídia.
const CONTENT_WRAPPERS = [
  ...VIEW_ONCE_WRAPPERS,
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'associatedChildMessage',
  'editedMessage'
];
const VIEW_ONCE_CACHE_LIMIT = 100;
const VIEW_ONCE_CACHE_TTL_MS = 30 * 60_000;
const viewOnceCache = new Map();

const MAX_IMAGE_PIXELS = 12_000_000;
const IMAGE_FORMATS = new Set(['jpeg', 'png', 'webp']);

export async function downloadMediaFromMessage(message, types = ['image'], { maxBytes = MAX_MEDIA_INPUT_BYTES } = {}) {
  if (containsViewOnce(message) || containsViewOnce(contextInfo(message).quotedMessage)) {
    throw new Error('Mídia de visualização única não pode ser copiada. Peça ao remetente que envie uma cópia normal.');
  }
  const current = unwrap(message);
  const quoted = unwrap({ message: contextInfo(message).quotedMessage });
  const candidates = [current, quoted];

  for (const type of types) {
    const media = candidates.map(content => content[`${type}Message`]).find(Boolean);
    if (!media) continue;

    const stream = await downloadContentFromMessage(media, type);
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
      size += chunk.length;
      if (size > maxBytes) {
        throw new Error(`A mídia deve ter no máximo ${Math.round(maxBytes / (1024 * 1024))} MB.`);
      }
      chunks.push(chunk);
    }
    if (!size) throw new Error('Não foi possível baixar a mídia da mensagem.');
    return { buffer: Buffer.concat(chunks), type, mimeType: media.mimetype || '' };
  }

  throw new Error(`Envie ou responda a ${types.map(type => type === 'sticker' ? 'uma figurinha' : 'uma imagem').join(' ou ')}.`);
}

/**
 * Abre todos os embrulhos (efêmera, visualização única, documento com legenda)
 * e devolve o conteúdo de mídia e se havia embrulho de visualização única.
 */
function unwrapContent(raw) {
  let content = raw?.message || raw || {};
  let viewOnce = false;
  for (let depth = 0; depth < 5 && content; depth += 1) {
    const wrapper = CONTENT_WRAPPERS.find(key => content[key]?.message);
    if (!wrapper) break;
    if (VIEW_ONCE_WRAPPERS.includes(wrapper)) viewOnce = true;
    content = content[wrapper].message;
  }
  return { content: content && typeof content === 'object' ? content : {}, viewOnce };
}

function mediaOf(content) {
  for (const type of VIEW_ONCE_TYPES) {
    const media = content?.[`${type}Message`];
    if (media) return { type, media };
  }
  return null;
}

function containsViewOnce(raw) {
  const { content, viewOnce } = unwrapContent(raw);
  if (viewOnce) return true;
  return mediaOf(content)?.media?.viewOnce === true;
}

/**
 * Guarda a mídia de visualização única recebida. Alguns clientes citam a
 * mensagem sem a mídia (só com o stanzaId), então revelar depois que ela foi
 * aberta só funciona com esta cópia em memória.
 */
export function rememberViewOnceMessage(message) {
  const id = message?.key?.id;
  if (!id) return;
  const { content, viewOnce } = unwrapContent(message?.message);
  const media = mediaOf(content);
  if (!media || (!viewOnce && media.media.viewOnce !== true)) return;

  viewOnceCache.delete(id);
  viewOnceCache.set(id, { content, at: Date.now() });
  while (viewOnceCache.size > VIEW_ONCE_CACHE_LIMIT) {
    viewOnceCache.delete(viewOnceCache.keys().next().value);
  }

  saveViewOnceMedia(id, descriptorOf(media)).catch(error => {
    logger.warn(`Falha ao guardar a visualização única: ${error.message}`);
  });
}

function descriptorOf({ type, media }) {
  return {
    type,
    mimetype: media.mimetype || '',
    url: media.url || '',
    directPath: media.directPath || '',
    mediaKey: media.mediaKey ? Buffer.from(media.mediaKey).toString('base64') : ''
  };
}

function fromDescriptor(item) {
  return {
    type: item.type,
    media: {
      url: item.url || undefined,
      directPath: item.directPath || undefined,
      mediaKey: item.mediaKey ? Buffer.from(item.mediaKey, 'base64') : undefined,
      mimetype: item.mimetype
    }
  };
}

function cachedViewOnce(stanzaId) {
  if (!stanzaId) return null;
  const entry = viewOnceCache.get(stanzaId);
  if (!entry) return null;
  if (Date.now() - entry.at > VIEW_ONCE_CACHE_TTL_MS) {
    viewOnceCache.delete(stanzaId);
    return null;
  }
  return entry.content;
}

/**
 * Baixa a mídia de uma mensagem (ou da citada) de visualização única para
 * reenviá-la como mídia normal. É o oposto de `downloadMediaFromMessage`, que
 * recusa visualização única: aqui é justamente o alvo.
 */
export async function downloadViewOnceMedia(message) {
  const info = contextInfo(message);
  const current = unwrapContent(message?.message);
  const quoted = unwrapContent(info.quotedMessage);
  const targets = [];

  // A cópia guardada quando a mensagem chegou vem primeiro: a citação costuma
  // chegar sem url/directPath depois que a mídia foi aberta. A versão em
  // armazenamento sobrevive a restart/deploy; a de memória é mais rápida.
  const persisted = await getViewOnceMedia(info.stanzaId).catch(() => null);
  if (persisted) targets.push(fromDescriptor(persisted));

  const storedMedia = mediaOf(cachedViewOnce(info.stanzaId) || {});
  if (storedMedia) targets.push(storedMedia);

  const currentMedia = mediaOf(current.content);
  if (currentMedia && (current.viewOnce || currentMedia.media.viewOnce === true)) {
    targets.push(currentMedia);
  }

  // A citação pode chegar achatada (sem o embrulho de visualização única).
  const quotedMedia = mediaOf(quoted.content);
  if (quotedMedia) targets.push(quotedMedia);

  let lastError;
  for (const { type, media } of targets) {
    try {
      const stream = await downloadContentFromMessage(media, type);
      const chunks = [];
      let size = 0;
      for await (const chunk of stream) {
        size += chunk.length;
        if (size > MAX_VIEW_ONCE_BYTES) throw new Error('A mídia deve ter no máximo 16 MB.');
        chunks.push(chunk);
      }
      if (!size) throw new Error('Não foi possível baixar a mídia da mensagem.');
      return {
        buffer: Buffer.concat(chunks),
        type,
        mimeType: media.mimetype || '',
        caption: media.caption || ''
      };
    } catch (error) {
      lastError = error;
    }
  }

  if (lastError) {
    throw new Error(`${lastError.message} — a mídia de visualização única pode já ter sido aberta. Peça para enviarem de novo.`);
  }
  throw new Error('Marque ou responda a uma imagem, vídeo ou áudio de visualização única.');
}

async function imageMetadata(buffer) {
  const metadata = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false }).metadata();
  if (!IMAGE_FORMATS.has(metadata.format)) {
    throw new Error('Formato não suportado. Use uma imagem JPEG, PNG ou WebP.');
  }
  return metadata;
}

async function encodeSticker(buffer, flip = false) {
  await imageMetadata(buffer);
  for (const quality of [82, 72, 62, 52, 42]) {
    let image = sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false }).rotate();
    if (flip) image = image.flop();
    const sticker = await image
      .resize(512, 512, {
        fit: 'contain',
        background: { r: 0, g: 0, b: 0, alpha: 0 }
      })
      .webp({ quality, effort: 4 })
      .toBuffer();
    if (sticker.length <= MAX_STICKER_BYTES) return sticker;
  }
  throw new Error('A imagem não coube no limite de 100 KB de uma figurinha. Tente uma imagem mais simples.');
}

export function createSticker(buffer) {
  return encodeSticker(buffer);
}

export function createFlippedSticker(buffer) {
  return encodeSticker(buffer, true);
}

export async function convertStickerToImage(buffer) {
  const metadata = await imageMetadata(buffer);
  if (metadata.format !== 'webp') {
    throw new Error('Responda a uma figurinha WebP para converter em imagem.');
  }
  const image = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false }).png().toBuffer();
  if (image.length > MAX_MEDIA_INPUT_BYTES) {
    throw new Error('A imagem convertida excedeu o limite de 5 MB.');
  }
  return image;
}

export async function normalizeProfilePhoto(buffer) {
  await imageMetadata(buffer);
  return sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false })
    .rotate()
    .resize(640, 640, { fit: 'cover', position: 'centre' })
    .jpeg({ quality: 85 })
    .toBuffer();
}

function escapeXml(text) {
  return text.replace(/[<>&'"]/g, character => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  })[character]);
}

export async function createMeme(buffer, topText, bottomText) {
  await imageMetadata(buffer);
  const { data: resized, info } = await sharp(buffer, { limitInputPixels: MAX_IMAGE_PIXELS, animated: false })
    .rotate()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const fontSize = Math.max(24, Math.min(64, Math.floor(900 / Math.max(topText.length, bottomText.length, 1))));
  const top = escapeXml(topText.toLocaleUpperCase('pt-BR'));
  const bottom = escapeXml(bottomText.toLocaleUpperCase('pt-BR'));
  const labels = [
    top && `<text x="50%" y="${fontSize + 18}" text-anchor="middle">${top}</text>`,
    bottom && `<text x="50%" y="${height - 18}" text-anchor="middle">${bottom}</text>`
  ].filter(Boolean).join('');
  const overlay = Buffer.from(
    `<svg width="${width}" height="${height}"><style>text{font-family:Arial,sans-serif;font-size:${fontSize}px;font-weight:bold;fill:white;stroke:black;stroke-width:3px;paint-order:stroke;}</style>${labels}</svg>`
  );
  const result = await sharp(resized).composite([{ input: overlay }]).jpeg({ quality: 85 }).toBuffer();
  if (result.length > MAX_MEDIA_INPUT_BYTES) {
    throw new Error('A imagem editada excedeu o limite de 5 MB.');
  }
  return result;
}

export default {
  downloadMediaFromMessage,
  downloadViewOnceMedia,
  rememberViewOnceMessage,
  createSticker,
  createFlippedSticker,
  convertStickerToImage,
  normalizeProfilePhoto,
  createMeme
};
