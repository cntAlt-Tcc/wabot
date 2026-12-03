import { jidNumber, normalizeJid } from './jid.js';

function participantId(participant) {
  return normalizeJid(participant?.id || participant?.jid || participant?.lid || '');
}

function participantNumber(participant) {
  return jidNumber(participant?.id || participant?.jid || participant?.lid || '');
}

function findParticipant(metadata, identities) {
  if (!metadata?.participants) return null;
  const wanted = new Set([
    normalizeJid(identities?.jid),
    ...(identities?.phones || []),
    ...(identities?.lids || [])
  ]);
  const wantedNumbers = new Set([...(identities?.phones || []), ...(identities?.lids || [])]);
  return metadata.participants.find(participant => {
    const id = participantId(participant);
    if (id && wanted.has(id)) return true;
    const number = participantNumber(participant);
    return number && wantedNumbers.has(number);
  }) || null;
}

function isAdminParticipant(participant) {
  if (!participant) return false;
  return participant.admin === 'admin' || participant.admin === 'superadmin';
}

function isGroupAdmin(metadata, identities) {
  return isAdminParticipant(findParticipant(metadata, identities));
}

function isGroupOwner(metadata, identities) {
  const participant = findParticipant(metadata, identities);
  return Boolean(participant && participant.admin === 'superadmin');
}

function isBotAdmin(metadata, botJid) {
  return isGroupAdmin(metadata, { jid: botJid, phones: [jidNumber(botJid)], lids: [] });
}

function isOwner(settings, identities) {
  const owners = new Set((settings?.ownerNumbers || []).map(String));
  const ownerLids = new Set((settings?.ownerLids || []).map(String));
  return (identities?.phones || []).some(number => owners.has(number))
    || (identities?.lids || []).some(lid => ownerLids.has(lid));
}

export {
  findParticipant,
  isAdminParticipant,
  isGroupAdmin,
  isGroupOwner,
  isBotAdmin,
  isOwner
};
