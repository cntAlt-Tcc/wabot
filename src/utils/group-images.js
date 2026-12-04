import { createDocument } from './document.js';
import { validateImage, MAX_IMAGE_BYTES } from './images.js';

const KINDS = new Set(['welcome', 'leave']);
const MAX_CACHED_GROUPS = 500;

export function createGroupImageManager(options = {}) {
  const documents = new Map();

  function documentFor(groupJid, kind) {
    if (!KINDS.has(kind)) throw new Error('Tipo de imagem de grupo inválido.');
    const groupId = String(groupJid || '').replace(/[^a-zA-Z0-9_-]/g, '-');
    if (!groupId) throw new Error('Identificador de grupo inválido.');
    const key = `${groupId}:${kind}`;
    if (!documents.has(key)) {
      if (documents.size >= MAX_CACHED_GROUPS * KINDS.size) {
        documents.delete(documents.keys().next().value);
      }
      documents.set(key, createDocument(`groups/${groupId}-${kind}-image.json`, () => ({
        mimeType: '',
        data: '',
        updatedAt: null
      }), options));
    }
    return documents.get(key);
  }

  async function saveGroupImage(groupJid, kind, buffer, mimeType) {
    const detected = validateImage(buffer, mimeType, MAX_IMAGE_BYTES);
    const document = documentFor(groupJid, kind);
    await document.update(current => {
      current.mimeType = detected;
      current.data = buffer.toString('base64');
      current.updatedAt = new Date().toISOString();
    });
    await document.flushNow();
    return { kind, mimeType: detected, size: buffer.length };
  }

  async function getGroupImage(groupJid, kind) {
    const image = await documentFor(groupJid, kind).read();
    if (!image.data) return null;
    const buffer = Buffer.from(image.data, 'base64');
    const detected = validateImage(buffer, image.mimeType, MAX_IMAGE_BYTES);
    return { buffer, mimeType: detected };
  }

  async function removeGroupImage(groupJid, kind) {
    const document = documentFor(groupJid, kind);
    await document.update(current => {
      current.mimeType = '';
      current.data = '';
      current.updatedAt = null;
    });
    await document.flushNow();
  }

  return { saveGroupImage, getGroupImage, removeGroupImage };
}

const groupImages = createGroupImageManager();
export const { saveGroupImage, getGroupImage, removeGroupImage } = groupImages;
export default groupImages;
