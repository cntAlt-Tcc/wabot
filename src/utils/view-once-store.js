import { createDocument } from './document.js';

const TTL_MS = 12 * 60 * 60_000;
const LIMIT = 40;

const document = createDocument('viewonce.json', () => ({ items: {} }));

/**
 * Guarda só o descritivo da mídia (url, directPath, mediaKey), não os bytes:
 * assim o `revelar` continua funcionando depois de um deploy/restart.
 */
export async function saveViewOnceMedia(id, descriptor) {
  if (!id) return;
  await document.update(doc => {
    doc.items ||= {};
    doc.items[id] = { ...descriptor, at: Date.now() };

    const alive = Object.entries(doc.items)
      .filter(([, item]) => Date.now() - (item.at || 0) < TTL_MS)
      .sort((a, b) => (b[1].at || 0) - (a[1].at || 0))
      .slice(0, LIMIT);
    doc.items = Object.fromEntries(alive);
  });
}

export async function getViewOnceMedia(id) {
  if (!id) return null;
  const stored = await document.read().catch(() => null);
  const item = stored?.items?.[id];
  if (!item || Date.now() - (item.at || 0) > TTL_MS) return null;
  return item;
}

export default { saveViewOnceMedia, getViewOnceMedia };
