import { jidNumber, normalizeJid } from './jid.js';

/**
 * No Baileys v7 o mesmo participante pode aparecer como `@lid`, como
 * `@s.whatsapp.net` ou com o telefone em `phoneNumber`. Comparar só `id`
 * deixa de reconhecer o dono e o admin em grupos que usam LID.
 */
function participantIds(participant) {
  return [
    participant?.id,
    participant?.jid,
    participant?.lid,
    participant?.phoneNumber,
    participant?.phoneJid,
    participant?.phoneNumberJid
  ].filter(Boolean);
}

function numbersOf(values) {
  return values.map(jidNumber).filter(Boolean);
}

function findParticipant(metadata, identities) {
  if (!metadata?.participants) return null;

  const wantedJids = new Set([identities?.jid, ...(identities?.jids || [])]
    .filter(Boolean)
    .map(normalizeJid));
  // Telefone e LID são a mesma pessoa: comparamos todos contra todos, porque
  // cada lado pode expor um formato diferente.
  const wantedNumbers = new Set(numbersOf([
    ...(identities?.phones || []),
    ...(identities?.lids || []),
    identities?.number
  ]));

  return metadata.participants.find(participant => {
    const ids = participantIds(participant);
    if (ids.some(id => wantedJids.has(normalizeJid(id)))) return true;
    return numbersOf(ids).some(number => wantedNumbers.has(number));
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

function isBotAdmin(metadata, botJid, botLid) {
  return isGroupAdmin(metadata, {
    jid: botJid,
    jids: [botLid].filter(Boolean),
    phones: numbersOf([botJid]),
    lids: numbersOf([botLid])
  });
}

function isOwner(settings, identities) {
  const owners = new Set([
    ...(settings?.ownerNumbers || []),
    ...(settings?.ownerLids || [])
  ].map(String));
  if (!owners.size) return false;

  const mine = [
    ...(identities?.phones || []),
    ...(identities?.lids || []),
    identities?.number
  ].filter(Boolean).map(String);

  return mine.some(number => owners.has(number));
}

export {
  findParticipant,
  isAdminParticipant,
  isGroupAdmin,
  isGroupOwner,
  isBotAdmin,
  isOwner
};
