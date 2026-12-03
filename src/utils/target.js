import { contextInfo } from './message.js';

function jidToNumber(jid) {
  return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '');
}

/** Alvo = menção ou autor da mensagem citada (nessa ordem). */
function resolveTarget(context) {
  const info = contextInfo(context.message);
  const mentioned = info.mentionedJid || [];
  if (mentioned.length > 0) {
    return { jid: mentioned[0], number: jidToNumber(mentioned[0]) };
  }
  if (info.participant) {
    return { jid: info.participant, number: jidToNumber(info.participant) };
  }
  return null;
}

export { resolveTarget, jidToNumber };
export default resolveTarget;
