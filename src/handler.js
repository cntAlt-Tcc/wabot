import { getRegistry } from './commands.js';
import { dispatchCommand } from './dispatch.js';
import { readSettings, updateSettings } from './settings.js';
import { createGroupDocument } from './utils/document.js';
import { resolveSender, isGroupJid, jidNumber } from './utils/jid.js';
import { mentionOf } from './utils/mentions.js';
import { isGroupAdmin, isBotAdmin, isOwner as checkOwner } from './utils/permissions.js';
import { deletedPlan, hasBlockedLink } from './utils/moderation.js';
import { countMessage, countCommand, noteRecentMessage, runtime } from './runtime.js';
import { rememberViewOnceMessage } from './utils/media.js';
import logger from './logger.js';
import { extractText, isIgnorableContent, contextInfo, contentKind } from './utils/message.js';
import { getAfk, clearAfk } from './utils/afk.js';
import { trackCommand } from './utils/stats.js';
import { getImage } from './utils/images.js';
import { getGroupImage } from './utils/group-images.js';
import { isInstanceOwner } from './utils/instance.js';

const GROUP_CACHE_TTL_MS = 60_000;
// Mensagens que chegam junto com uma reconexão podem ser antigas. Executar um
// comando de horas atrás parece spam para o WhatsApp e ajuda a derrubar o
// número, então só o que foi enviado perto da conexão atual é processado.
const MESSAGE_GRACE_MS = 60_000;

const FLOOD_WARN_INTERVAL_MS = 30_000;
const NOT_ADMIN_WARN_INTERVAL_MS = 10 * 60_000;
const notAdminWarned = new Map();

/** Sem admin o bot não consegue apagar nada; avisa para o grupo não achar que a regra está quebrada. */
function warnNotAdmin(sock, jid) {
  const last = notAdminWarned.get(jid) || 0;
  if (Date.now() - last < NOT_ADMIN_WARN_INTERVAL_MS) return null;
  notAdminWarned.set(jid, Date.now());
  if (notAdminWarned.size > 200) notAdminWarned.delete(notAdminWarned.keys().next().value);
  return sock.sendMessage(jid, {
    text: '⚠️ Preciso ser *administrador* do grupo para apagar mensagens (anti-link / anti-flood).'
  }).catch(() => {});
}
const RECENT_TTL_MS = 10 * 60_000;
const floodWindow = new Map();
const floodWarnings = new Map();
const recentMessages = new Map();
const groupCache = new Map();
const groupDocs = new Map();



function groupDocument(jid) {
  if (!groupDocs.has(jid)) {
    if (groupDocs.size > 500) groupDocs.delete(groupDocs.keys().next().value);
    groupDocs.set(jid, createGroupDocument(jid));
  }
  return groupDocs.get(jid);
}

async function getGroupMetadata(sock, jid) {
  const cached = groupCache.get(jid);
  if (cached && Date.now() - cached.at < GROUP_CACHE_TTL_MS) return cached.data;
  try {
    const data = await sock.groupMetadata(jid);
    groupCache.set(jid, { data, at: Date.now() });
    return data;
  } catch {
    return cached?.data || null;
  }
}

function invalidateGroupMetadata(jid) {
  groupCache.delete(jid);
}

async function enforceGroupRules({ sock, message, jid, text, identities, metadata, isAdmin, isOwner, botAdmin, doc }) {
  if (isAdmin || isOwner) return false;
  const settings = await doc.read();

  if (settings.muted && settings.muted[identities.number]) {
    await sock.sendMessage(jid, { delete: message.key }).catch(() => {});
    return true;
  }

  if (settings.antilink && hasBlockedLink(text)) {
    if (!botAdmin) {
      await warnNotAdmin(sock, jid);
      return false;
    }
    await sock.sendMessage(jid, { delete: message.key }).catch(() => {});
    await sock.sendMessage(jid, {
      text: `🔗 @${identities.number} links não são permitidos neste grupo.`,
      mentions: [identities.jid]
    }).catch(() => {});
    return true;
  }

  if (settings.antiflood && registerFloodMessage(jid, identities.number, settings)) {
    if (!botAdmin) {
      await warnNotAdmin(sock, jid);
      return false;
    }
    await sock.sendMessage(jid, { delete: message.key }).catch(() => {});
    const last = floodWarnings.get(`${jid}|${identities.number}`) || 0;
    if (Date.now() - last > FLOOD_WARN_INTERVAL_MS) {
      floodWarnings.set(`${jid}|${identities.number}`, Date.now());
      await sock.sendMessage(jid, {
        text: `🌊 @${identities.number} está enviando mensagens rápido demais.`,
        mentions: [identities.jid]
      }).catch(() => {});
    }
    return true;
  }

  if (settings.onlyAdmins) {
    if (!botAdmin) {
      await warnNotAdmin(sock, jid);
      return false;
    }
    await sock.sendMessage(jid, { delete: message.key }).catch(() => {});
    return true;
  }

  return false;
}

/**
 * Anti-flood: conta mensagens por membro na janela configurada. Só age quando
 * o grupo ativou, para não punir conversa normal.
 */
function registerFloodMessage(jid, number, settings) {
  if (!number) return false;
  const key = `${jid}|${number}`;
  const windowMs = (settings.floodSeconds || 10) * 1000;
  const limit = settings.floodLimit || 5;
  const now = Date.now();
  const stamps = (floodWindow.get(key) || []).filter(at => now - at < windowMs);
  stamps.push(now);
  floodWindow.set(key, stamps);
  if (floodWindow.size > 500) floodWindow.delete(floodWindow.keys().next().value);
  return stamps.length > limit;
}

function buildContext({ sock, message, jid, isGroup, identities, metadata, settings, registry, text, pushName, isAdmin, isOwner }) {
  const send = (content, options = {}) => {
    countMessage('out');
    return sock.sendMessage(jid, content, options);
  };

  // Resultado do comando: o dispatch usa isso para escolher a reação final.
  const result = { failed: false, warning: false };
  const reply = (content, options) => send(typeof content === 'string' ? { text: content } : content, { quoted: message, ...options });

  return {
    socket: sock,
    message,
    jid,
    isGroup,
    isAdmin,
    isOwner,
    isBotAdmin: isGroup ? isBotAdmin(metadata, sock.user?.id, sock.user?.lid) : false,
    groupMetadata: metadata,
    groupDoc: isGroup ? groupDocument(jid) : null,
    sender: identities,
    pushName: pushName || '',
    text,
    settings,
    registry,
    prefix: settings.prefix,
    send,
    reply: (content, options = {}) => send(typeof content === 'string' ? { text: content } : content, { quoted: message, ...options }),
    react: emoji => sock.sendMessage(jid, { react: { text: emoji, key: message.key } }).catch(() => {})
  };
}

async function handleAutoReply({ sock, message, jid, text, doc, prefix }) {
  if (!text || text.trim().startsWith(prefix)) return false;
  const settings = await doc.read();
  if (!settings.autoReplyEnabled || !Array.isArray(settings.autoReplies)) return false;

  const normalized = text.trim().toLocaleLowerCase('pt-BR');
  const response = settings.autoReplies.find(item =>
    item?.trigger && item.trigger.toLocaleLowerCase('pt-BR') === normalized
  )?.response;
  if (!response) return false;

  await sock.sendMessage(jid, { text: response }, { quoted: message });
  return true;
}


async function handleAfk({ sock, message, jid, isGroup, identities, text, settings }) {
  const mine = await getAfk(identities.number);
  if (mine) {
    await clearAfk(identities.number);
    const isCommand = text.trim().startsWith(settings.prefix);
    if (!isCommand) {
      await sock.sendMessage(jid, { text: `👋 Que bom te ver de volta, @${identities.number}!` , mentions: [identities.jid] }).catch(() => {});
    }
  }

  if (!isGroup) return;
  const mentioned = contextInfo(message).mentionedJid || [];
  for (const target of mentioned) {
    const afk = await getAfk(jidNumber(target));
    if (afk) {
      await sock.sendMessage(jid, {
        text: `💤 @${jidNumber(target)} está ausente desde ${new Date(afk.since).toLocaleString('pt-BR')}\n📝 ${afk.reason}`,
        mentions: [target]
      }).catch(() => {});
    }
  }
}

const handled = new Set();
const HANDLED_LIMIT = 500;
const learnedLids = new Set();

/**
 * O mesmo evento pode chegar por dois sockets (reconexão) ou por 'notify' e
 * 'append'. Sem isso, um comando digitado uma vez é executado várias.
 */
function messageTimestampMs(message) {
  const raw = message?.messageTimestamp;
  if (raw === null || raw === undefined) return null;
  if (typeof raw === 'number') return raw * 1000;
  if (typeof raw === 'bigint') return Number(raw) * 1000;
  if (typeof raw.toNumber === 'function') return raw.toNumber() * 1000;
  const value = Number(raw);
  return Number.isFinite(value) ? value * 1000 : null;
}

function isStaleMessage(message) {
  const sentAt = messageTimestampMs(message);
  if (!sentAt || !runtime.connectedAt) return false;
  return sentAt < runtime.connectedAt - MESSAGE_GRACE_MS;
}

function alreadyHandled(message) {
  const id = message?.key?.id;
  if (!id) return false;
  const key = `${message.key.remoteJid}|${id}`;
  if (handled.has(key)) return true;
  handled.add(key);
  if (handled.size > HANDLED_LIMIT) handled.delete(handled.values().next().value);
  return false;
}

/**
 * Quem fala por `@lid` não tem o telefone na mensagem. Quando o dono aparece
 * com os dois formatos, guardamos o LID para reconhecê-lo nas próximas.
 */
function learnOwnerLids(identities, settings) {
  const known = new Set(settings.ownerLids || []);
  const novos = (identities.lids || []).filter(lid => lid && !known.has(lid) && !learnedLids.has(lid));
  if (!novos.length) return;

  for (const lid of novos) learnedLids.add(lid);
  updateSettings(current => {
    for (const lid of novos) if (!current.ownerLids.includes(lid)) current.ownerLids.push(lid);
  }).catch(error => logger.warn(`Falha ao guardar o LID do dono: ${error.message}`));
}

function rememberMessage(message, identities, text) {
  const id = message?.key?.id;
  if (!id) return;
  recentMessages.set(id, {
    jid: message.key.remoteJid,
    number: identities.number,
    jidSender: identities.jid,
    mention: identities.mention,
    mentionNumber: identities.mentionNumber,
    text: text || '',
    key: message.key,
    message: message.message,
    at: Date.now()
  });
  if (recentMessages.size > 300) recentMessages.delete(recentMessages.keys().next().value);
}

function revokedId(message) {
  const protocol = message?.message?.protocolMessage;
  if (!protocol) return null;
  // 0 = REVOKE; alguns clientes mandam a string.
  if (protocol.type !== 0 && protocol.type !== 'REVOKE') return null;
  return protocol.key?.id || null;
}

async function handleRevoke(sock, message, originalId) {
  const jid = message.key.remoteJid;
  if (!isGroupJid(jid)) return;
  const doc = groupDocument(jid);
  const settings = await doc.read();
  if (!settings.antidelete) return;

  const original = recentMessages.get(originalId);
  if (!original || Date.now() - original.at > RECENT_TTL_MS) return;

  const metadata = await getGroupMetadata(sock, jid);
  const target = mentionOf(metadata, original.jidSender);
  const plan = deletedPlan({ ...original, mentionNumber: target.number });
  await sock.sendMessage(jid, { text: plan.text, mentions: target.jids }).catch(() => {});
  if (plan.forward) {
    await sock.sendMessage(jid, { forward: plan.forward }).catch(() => {});
  }
}

async function handleMessage(sock, message) {
  // Se outra instância é dona da trava, esta não pode responder nada.
  if (!isInstanceOwner()) return;

  const key = message?.key;
  if (!key?.remoteJid) return;

  const jid = key.remoteJid;
  if (isJidGroupBroadcast(jid)) return;
  if (isStaleMessage(message)) return;

  if (isIgnorableContent(message)) return;

  const text = extractText(message);
  const settings = await readSettings();
  if (key.fromMe && !settings.selfMode) return;

  if (settings.readMessages) {
    sock.readMessages([key]).catch(() => {});
  }

  countMessage('in');

  const isGroup = isGroupJid(jid);
  const identities = resolveSender(message);
  const metadata = isGroup ? await getGroupMetadata(sock, jid) : null;
  const pushName = message.pushName || '';
  noteRecentMessage({
    chatJid: jid,
    chatName: isGroup ? (metadata?.subject || 'Grupo') : (pushName || identities.number || jidNumber(jid)),
    isGroup,
    fromMe: Boolean(key.fromMe),
    fromJid: identities.jid || null,
    fromName: pushName || identities.number || jidNumber(jid),
    text,
    kind: contentKind(message)
  });
  const isAdmin = isGroup ? isGroupAdmin(metadata, identities) : false;
  const isOwner = checkOwner(settings, identities);
  if (isOwner) learnOwnerLids(identities, settings);

  if (isGroup) {
    const doc = groupDocument(jid);
    const botAdmin = isBotAdmin(metadata, sock.user?.id, sock.user?.lid);
    const blocked = await enforceGroupRules({ sock, message, jid, text, identities, metadata, isAdmin, isOwner, botAdmin, doc });
    if (blocked) return;
    if (await handleAutoReply({ sock, message, jid, text, doc, prefix: settings.prefix })) return;
  }

  // Mídia sem texto também precisa passar pelas regras (mute/somente admins),
  // mas não é comando.
  rememberMessage(message, identities, text);

  if (!text) return;

  await handleAfk({ sock, message, jid, isGroup, identities, text, settings });

  const registry = await getRegistry();
  const context = buildContext({
    sock, message, jid, isGroup, identities, metadata, settings, registry,
    text, pushName, isAdmin, isOwner
  });

  const result = await dispatchCommand({ text, registry, context, logger });
  if (result) {
    countCommand();
    trackCommand(result.command, identities.number);
  }
}

function isJidGroupBroadcast(jid) {
  return jid === 'status@broadcast' || jid.endsWith('@broadcast') || jid.endsWith('@newsletter');
}

async function handleParticipants(sock, update) {
  if (!isInstanceOwner()) return;

  const { id: jid, participants, action } = update || {};
  if (!jid || !participants?.length) return;
  invalidateGroupMetadata(jid);

  if (action !== 'add' && action !== 'remove') return;

  const doc = groupDocument(jid);
  const settings = await doc.read();
  const isWelcome = action === 'add';
  if (!settings[isWelcome ? 'welcome' : 'leave']) return;

  const metadata = await getGroupMetadata(sock, jid);
  const groupName = metadata?.subject || 'grupo';
  const type = isWelcome ? 'welcome' : 'leave';
  const template = settings[isWelcome ? 'welcomeText' : 'leaveText']
    || (isWelcome ? '👋 Seja bem-vindo(a), @{numero}!' : '👋 {nome} saiu do grupo.');
  const image = await getGroupImage(jid, type) || await getImage(type);

  for (const participant of participants) {
    const target = mentionOf(metadata, participant.id || participant);
    const text = template
      .replaceAll('{numero}', target.number)
      .replaceAll('{grupo}', groupName)
      .replaceAll('{nome}', target.number);
    const content = image
      ? { image: image.buffer, mimetype: image.mimeType, caption: text, mentions: target.jids }
      : { text, mentions: target.jids };
    await sock.sendMessage(jid, content);
  }
}

export function attachHandlers(sock, { logger }) {
  sock.ev.on('messages.upsert', async event => {
    if (event.type !== 'notify' && event.type !== 'append') return;
    for (const message of event.messages) {
      if (alreadyHandled(message)) continue;
      if (isStaleMessage(message)) continue;
      // Mídia de visualização única não tem texto e seria descartada adiante,
      // mas precisa ficar em memória para o comando revelar.
      rememberViewOnceMessage(message);

      const originalId = revokedId(message);
      if (originalId) {
        try {
          await handleRevoke(sock, message, originalId);
        } catch (error) {
          logger.error(`Erro no anti-apagar: ${error.message}`);
        }
        continue;
      }

      try {
        await handleMessage(sock, message);
      } catch (error) {
        logger.error(`Erro ao processar mensagem: ${error.message}`);
      }
    }
  });

  sock.ev.on('group-participants.update', async update => {
    try {
      await handleParticipants(sock, update);
    } catch (error) {
      logger.error(`Erro no evento de participantes: ${error.message}`);
    }
  });

  sock.ev.on('groups.update', updates => {
    for (const update of updates || []) {
      if (update?.id) invalidateGroupMetadata(update.id);
    }
  });
}

export { handleMessage, handleAutoReply, groupDocument, invalidateGroupMetadata };
export default attachHandlers;
