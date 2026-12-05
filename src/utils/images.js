import { createDocument } from './document.js';

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
export const IMAGE_KINDS = ['menu', 'menumemb', 'menuadm', 'menudono', 'menusalas', 'welcome', 'leave'];

const documents = new Map(IMAGE_KINDS.map(kind => [
  kind,
  createDocument(`images/${kind}.json`, () => ({ mimeType: '', data: '', updatedAt: null }))
]));

class ImageInputError extends Error {
  constructor(message) {
    super(message);
    this.statusCode = 400;
  }
}

function documentFor(kind) {
  const document = documents.get(kind);
  if (!document) throw new ImageInputError('Tipo de imagem inválido.');
  return document;
}

function detectedMimeType(buffer) {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg';
  }
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return 'image/png';
  }
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

export function validateImage(buffer, mimeType, maxBytes = MAX_IMAGE_BYTES) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new ImageInputError('Envie um arquivo de imagem válido.');
  }
  if (buffer.length > maxBytes) {
    throw new ImageInputError(`A imagem deve ter no máximo ${Math.floor(maxBytes / 1024 / 1024)} MB.`);
  }

  const detected = detectedMimeType(buffer);
  const declared = String(mimeType || '').toLowerCase().split(';')[0].trim();
  if (!detected || detected !== declared) {
    throw new ImageInputError('Formato inválido. Use uma imagem JPEG, PNG ou WebP.');
  }
  return detected;
}

export async function saveImage(kind, buffer, mimeType) {
  const detected = validateImage(buffer, mimeType);
  const document = documentFor(kind);
  await document.update(current => {
    current.mimeType = detected;
    current.data = buffer.toString('base64');
    current.updatedAt = new Date().toISOString();
  });
  await document.flushNow();
  return { kind, mimeType: detected, size: buffer.length };
}

export async function getImage(kind) {
  const image = await documentFor(kind).read();
  if (!image.data) return null;
  const buffer = Buffer.from(image.data, 'base64');
  if (!buffer.length || detectedMimeType(buffer) !== image.mimeType) {
    throw new Error(`A imagem configurada para ${kind} está inválida.`);
  }
  return { buffer, mimeType: image.mimeType };
}

export async function removeImage(kind) {
  const document = documentFor(kind);
  await document.update(current => {
    current.mimeType = '';
    current.data = '';
    current.updatedAt = null;
  });
  await document.flushNow();
}

export async function imageStatuses() {
  const entries = await Promise.all(IMAGE_KINDS.map(async kind => {
    const image = await documentFor(kind).read();
    return [kind, Boolean(image.data)];
  }));
  return Object.fromEntries(entries);
}

export default { saveImage, getImage, removeImage, imageStatuses };
