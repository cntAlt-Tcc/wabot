import { contextInfo } from './message.js';
import { findGroupParticipant, mentionJid } from './mentions.js';

function jidToNumber(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

/**
 * Alvo = menção ou autor da mensagem citada (nessa ordem).
 *
 * `jid` é o identificador cru do WhatsApp (em grupo com LID pode ser `@lid`) e
 * continua sendo o que vai nas chamadas de grupo; `mention` é o telefone, que é
 * o que aparece destacado no texto.
 */
function resolveTarget(context) {
  const info = contextInfo(context.message);
  const jid = (info.mentionedJid || [])[0] || info.participant || null;
  if (!jid) return null;

  const mention = mentionJid(findGroupParticipant(context.groupMetadata, jid)) || jid;
  return {
    jid,
    number: jidToNumber(jid),
    mention,
    mentionNumber: jidToNumber(mention)
  };
}

export { resolveTarget, jidToNumber };
export default resolveTarget;
