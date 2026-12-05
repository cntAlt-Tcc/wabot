const GROUP_SUFFIX = '@g.us';
const LID_SUFFIX = '@lid';

function normalizeJid(jid) {
  if (!jid) return '';
  const [user, server] = String(jid).split('@');
  const withoutDevice = user.split(':')[0];
  return server ? `${withoutDevice}@${server}` : withoutDevice;
}

function jidNumber(jid) {
  if (!jid) return '';
  return normalizeJid(jid).split('@')[0].replace(/\D/g, '');
}

function isGroupJid(jid) {
  return typeof jid === 'string' && jid.endsWith(GROUP_SUFFIX);
}

function isLidJid(jid) {
  return typeof jid === 'string' && jid.endsWith(LID_SUFFIX);
}

/**
 * Um participante no Baileys v7 pode vir como `@lid` (identificador interno) em
 * vez do telefone. Guardamos os dois lados para o dono ser reconhecido nos dois
 * formatos.
 */
function resolveSender(message) {
  const key = message?.key || {};
  const jid = key.participant || key.remoteJid || '';
  const phones = new Set();
  const lids = new Set();

  if (isLidJid(jid)) lids.add(jidNumber(jid));
  else if (jid) phones.add(jidNumber(jid));

  for (const alt of [key.participantAlt, key.remoteJidAlt]) {
    if (!alt) continue;
    if (isLidJid(alt)) lids.add(jidNumber(alt));
    else phones.add(jidNumber(alt));
  }

  const phone = [...phones][0];
  return {
    jid,
    number: jidNumber(jid),
    isLid: isLidJid(jid),
    phones: [...phones].filter(Boolean),
    lids: [...lids].filter(Boolean),
    // Quem manda mensagem em grupo com LID: o texto da menção usa o telefone.
    mention: phone ? `${phone}@s.whatsapp.net` : jid,
    mentionNumber: phone || jidNumber(jid)
  };
}

export { normalizeJid, jidNumber, isGroupJid, isLidJid, resolveSender, GROUP_SUFFIX, LID_SUFFIX };
