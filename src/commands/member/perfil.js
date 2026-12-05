import { resolveTarget } from '../../utils/target.js';
import { userCommandCount } from '../../utils/stats.js';
import { findParticipant } from '../../utils/permissions.js';

const ROLE = { superadmin: '👑 Dono do grupo', admin: '🛡️ Administrador', member: '👤 Membro' };

export default {
  name: 'perfil',
  description: 'Mostra as informações de um membro',
  commands: ['perfil', 'profile', 'quem'],
  usage: '{prefix}perfil [user]',
  groupOnly: true,
  handle: async ({ reply, message, groupMetadata, groupDoc, sender, settings, pushName }) => {
    const target = resolveTarget({ message, groupMetadata }) || sender;
    const participant = findParticipant(groupMetadata, { jid: target.jid, phones: [target.number] });
    const doc = await groupDoc.read();
    const warns = doc.warnings?.[target.number]?.count || 0;
    const count = await userCommandCount(target.number).catch(() => 0);
    const isSelf = target.jid === sender.jid;

    const lines = [
      '👤 *PERFIL*',
      `📞 Número: ${target.mentionNumber || target.number}`,
      ...(isSelf && pushName ? [`🏷️ Nome: ${pushName}`] : []),
      `🛡️ Cargo: ${ROLE[participant?.admin] || ROLE.member}`,
      `🧩 Comandos usados: ${count}`,
      `⚠️ Advertências: ${warns}`
    ];
    if ((settings.ownerNumbers || []).includes(target.mentionNumber || target.number)) lines.push('👑 Dono do bot');

    await reply(lines.join('\n'), { mentions: target.mentions || [target.mention || target.jid].filter(Boolean) });
  }
};
