import { isLidJid, jidNumber, normalizeJid } from './jid.js';

const PHONE_FIELDS = ['phoneNumber', 'phoneJid', 'phoneNumberJid', 'jid'];
const LID_MODE = 'lid';

function candidatesOf(participant) {
  if (typeof participant === 'string') return [participant];
  if (!participant) return [];
  return [...PHONE_FIELDS.map(field => participant[field]), participant.id, participant.lid].filter(Boolean);
}

/** Alguns campos vêm sem servidor (`5547999999999`); menção exige o JID completo. */
function withServer(jid) {
  const normalized = normalizeJid(jid);
  if (!normalized) return '';
  return normalized.includes('@') ? normalized : `${normalized}@s.whatsapp.net`;
}

/** Todos os JIDs que o Baileys deu para o participante (telefone, LID, ...). */
export function participantJids(participant) {
  return [...new Set(candidatesOf(participant).map(withServer).filter(Boolean))];
}

/**
 * O grupo diz em que formato ele endereça as pessoas (`addressingMode`): em
 * grupo LID só o LID destaca, em grupo normal só o telefone. Errar o formato faz
 * o WhatsApp imprimir o número cru em vez de marcar.
 */
export function isLidGroup(metadata) {
  return String(metadata?.addressingMode || '').toLowerCase() === LID_MODE;
}

/** JIDs de menção na ordem certa para o grupo, com o formato dele na frente. */
export function mentionJidsFor(metadata, participantOrJid) {
  const participant = findGroupParticipant(metadata, participantOrJid) || participantOrJid;
  const all = participantJids(participant);
  const preferred = isLidGroup(metadata) ? all.filter(isLidJid) : all.filter(jid => !isLidJid(jid));
  const rest = all.filter(jid => !preferred.includes(jid));
  return [...preferred, ...rest];
}

/** JID de menção preferido (sem metadata, o telefone vem primeiro). */
export function mentionJid(participant) {
  const all = participantJids(participant);
  return all.find(jid => !isLidJid(jid)) || all[0] || '';
}

/** Acha o participante pelo LID ou pelo telefone: os dois lados são a mesma pessoa. */
export function findGroupParticipant(metadata, jid) {
  const wanted = jidNumber(jid);
  if (!wanted) return null;
  return (metadata?.participants || []).find(participant =>
    candidatesOf(participant).some(candidate => jidNumber(candidate) === wanted)
  ) || null;
}

/** `{ jid, jids, number, text }` prontos para destacar alguém no texto. */
export function mentionOf(metadata, jid) {
  const jids = mentionJidsFor(metadata, jid);
  const chosen = jids[0] || withServer(jid);
  const number = jidNumber(chosen);
  return { jid: chosen, jids: jids.length ? jids : [chosen].filter(Boolean), number, text: `@${number}` };
}

export default { mentionJid, mentionJidsFor, mentionOf, findGroupParticipant, participantJids, isLidGroup };
