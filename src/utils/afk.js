import { createDocument } from './document.js';

const document = createDocument('afk.json', () => ({}));

async function listAfk() {
  return document.read();
}

async function setAfk(number, reason) {
  await document.update(current => {
    current[number] = { reason: reason || 'Ausente', since: new Date().toISOString() };
  });
  return document.read();
}

async function clearAfk(number) {
  const entries = await document.read();
  if (!entries[number]) return null;
  const previous = entries[number];
  await document.update(current => {
    delete current[number];
  });
  return previous;
}

async function getAfk(number) {
  const entries = await document.read();
  return entries[number] || null;
}

export { listAfk, setAfk, clearAfk, getAfk };
export default { listAfk, setAfk, clearAfk, getAfk };
