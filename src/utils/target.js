import { contextInfo } from './message.js';
import { mentionOf } from './mentions.js';

function jidToNumber(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

/**
 * Alvo = menção ou autor da mensagem citada (nessa ordem).
 *
 * `jid` é o identificador cru do WhatsApp (o que vai nas chamadas de grupo);
 * `mention`/`mentionNumber` são o formato que o grupo usa para destacar e
 * `mentions` já vem com os dois lados (telefone e LID) para o WhatsApp achar.
 */
function resolveTarget(context) {
  const info = contextInfo(context.message);
  const jid = (info.mentionedJid || [])[0] || info.participant || null;
  if (!jid) return null;

  const mention = mentionOf(context.groupMetadata, jid);
  return {
    jid,
    number: jidToNumber(jid),
    mention: mention.jid,
    mentionNumber: mention.number,
    mentions: mention.jids
  };
}

export { resolveTarget, jidToNumber };
export default resolveTarget;
