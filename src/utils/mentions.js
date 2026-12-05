import { isGroupJid, isLidJid, jidNumber, normalizeJid } from './jid.js';

const PHONE_FIELDS = ['phoneNumber', 'phoneJid', 'phoneNumberJid', 'jid'];

/** Todos os JIDs que o Baileys deu para o participante (LID, telefone, ...). */
export function participantJids(participant) {
  return candidatesOf(participant).map(normalizeJid);
}

function candidatesOf(participant) {
  if (typeof participant === 'string') return [participant];
  if (!participant) return [];
  return [...PHONE_FIELDS.map(field => participant[field]), participant.id, participant.lid].filter(Boolean);
}

/**
 * JID que o WhatsApp destaca em `@menção`. Em grupo com LID o Baileys entrega
 * `id: '...@lid'` e o telefone em `phoneNumber`; quem manda o LID no texto vê
 * `@46734310932510` sem destaque, então preferimos o telefone quando existe.
 */
export function mentionJid(participant) {
  const list = candidatesOf(participant).map(normalizeJid);
  return list.find(jid => jid && !isLidJid(jid) && !isGroupJid(jid)) || list[0] || '';
}

/** Acha o participante pelo LID ou pelo telefone: os dois lados são a mesma pessoa. */
export function findGroupParticipant(metadata, jid) {
  const wanted = jidNumber(jid);
  if (!wanted) return null;
  return (metadata?.participants || []).find(participant =>
    candidatesOf(participant).some(candidate => jidNumber(candidate) === wanted)
  ) || null;
}

/** `{ jid, number, text }` prontos para destacar alguém no texto. */
export function mentionOf(metadata, jid) {
  const resolved = mentionJid(findGroupParticipant(metadata, jid)) || normalizeJid(jid);
  const number = jidNumber(resolved);
  return { jid: resolved, number, text: `@${number}` };
}

export default { mentionJid, findGroupParticipant, mentionOf, participantJids };
