const BOX_TOP = '╭━─━─────────────━─━╮';
const BOX_BOTTOM = '╰━─━─────────────━─━╯';
const HEADER_WIDTH = 19;
const ITEM_PREFIX = '┃⤷ ';
const ITEM_CONTINUATION = '┃   ';
const LINE_WIDTH = 58;
const MENU_COMMANDS = new Set(['menu', 'menumemb', 'menuadm', 'menudono']);

const CATEGORY_ORDER = {
  member: ['BÁSICO', 'MÍDIA E FIGURINHAS', 'UTILIDADES'],
  admin: ['GERENCIAMENTO DE MEMBROS', 'MODERAÇÃO', 'CONTROLE DO GRUPO', 'RESPOSTAS AUTOMÁTICAS', 'CONFIGURAÇÃO DO GRUPO', 'IMAGENS DE ENTRADA E SAÍDA', 'INFORMAÇÕES DO GRUPO', 'MÍDIA DO GRUPO'],
  owner: ['PERSONALIZAÇÃO', 'WHATSAPP', 'DONOS', 'IMAGENS', 'SISTEMA']
};

const CATEGORY_EMOJI = {
  'BÁSICO': '🩸',
  'MÍDIA E FIGURINHAS': '🎨',
  'UTILIDADES': '🧰',
  'GERENCIAMENTO DE MEMBROS': '👥',
  'MODERAÇÃO': '⚠️',
  'CONTROLE DO GRUPO': '🔒',
  'RESPOSTAS AUTOMÁTICAS': '🤖',
  'CONFIGURAÇÃO DO GRUPO': '⚙️',
  'IMAGENS DE ENTRADA E SAÍDA': '🖼️',
  'INFORMAÇÕES DO GRUPO': 'ℹ️',
  'MÍDIA DO GRUPO': '📷',
  'PERSONALIZAÇÃO': '🩸',
  'WHATSAPP': '💬',
  'DONOS': '👑',
  'IMAGENS': '🖼️',
  'SISTEMA': '🛠️',
  'MENUS': '🗂️',
  'OUTROS': '📦'
};

const COMMAND_CATEGORIES = {
  ping: 'BÁSICO',
  id: 'BÁSICO',
  afk: 'UTILIDADES',
  poll: 'UTILIDADES',
  warns: 'UTILIDADES',
  sticker: 'MÍDIA E FIGURINHAS',
  toimage: 'MÍDIA E FIGURINHAS',
  smeme: 'MÍDIA E FIGURINHAS',
  flipsticker: 'MÍDIA E FIGURINHAS',
  revelar: 'MÍDIA E FIGURINHAS',
  qr: 'UTILIDADES',
  antilink: 'CONTROLE DO GRUPO',
  onlyadmin: 'CONTROLE DO GRUPO',
  groupmode: 'CONTROLE DO GRUPO',
  welcome: 'CONTROLE DO GRUPO',
  welcomeimage: 'IMAGENS DE ENTRADA E SAÍDA',
  leaveimage: 'IMAGENS DE ENTRADA E SAÍDA',
  removewelcomeimage: 'IMAGENS DE ENTRADA E SAÍDA',
  removeleaveimage: 'IMAGENS DE ENTRADA E SAÍDA',
  autoreply: 'RESPOSTAS AUTOMÁTICAS',
  setgroupname: 'CONFIGURAÇÃO DO GRUPO',
  setgroupdesc: 'CONFIGURAÇÃO DO GRUPO',
  groupinfo: 'INFORMAÇÕES DO GRUPO',
  link: 'INFORMAÇÕES DO GRUPO',
  resetlink: 'INFORMAÇÕES DO GRUPO',
  delete: 'INFORMAÇÕES DO GRUPO',
  tagall: 'GERENCIAMENTO DE MEMBROS',
  hidetag: 'GERENCIAMENTO DE MEMBROS',
  warn: 'MODERAÇÃO',
  unwarn: 'MODERAÇÃO',
  mute: 'GERENCIAMENTO DE MEMBROS',
  unmute: 'GERENCIAMENTO DE MEMBROS',
  ban: 'GERENCIAMENTO DE MEMBROS',
  promote: 'GERENCIAMENTO DE MEMBROS',
  demote: 'GERENCIAMENTO DE MEMBROS',
  add: 'GERENCIAMENTO DE MEMBROS',
  setgrouppic: 'MÍDIA DO GRUPO',
  setprefix: 'PERSONALIZAÇÃO',
  setname: 'PERSONALIZAÇÃO',
  selfmode: 'PERSONALIZAÇÃO',
  autoread: 'WHATSAPP',
  block: 'WHATSAPP',
  unblock: 'WHATSAPP',
  groups: 'WHATSAPP',
  addowner: 'DONOS',
  delowner: 'DONOS',
  image: 'IMAGENS',
  stats: 'SISTEMA',
  logs: 'SISTEMA',
  restart: 'SISTEMA',
  logout: 'SISTEMA'
};

function commandLabel(entry, prefix) {
  return entry.usage
    ? entry.usage.replaceAll('{prefix}', prefix)
    : `${prefix}${entry.name}`;
}

function formatTime(date = new Date()) {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function messagePing(message, now = Date.now()) {
  const value = message?.messageTimestamp;
  const seconds = typeof value?.toNumber === 'function' ? value.toNumber() : Number(value);
  if (!Number.isFinite(seconds) || seconds <= 0) return 'indisponível';
  return `~${Math.max(0, Math.round(now - seconds * 1000))}ms`;
}

export function menuDetails({ pushName, message, now = new Date() }) {
  return {
    userName: pushName || 'Usuário',
    time: formatTime(now),
    ping: messagePing(message, now.getTime())
  };
}

function centered(text) {
  const pad = Math.max(2, Math.floor((HEADER_WIDTH - [...text].length) / 2));
  return `┃${' '.repeat(pad)}${text}`;
}

function header({ botName, ownerName, userName, time, ping }) {
  return [
    BOX_TOP,
    centered(`*_${botName || 'WaBot'} / By ${ownerName || 'Dono'}_*`),
    centered(`_${time || formatTime()} / ${userName || 'Usuário'} / Ping: ${ping || 'indisponível'}_`),
    BOX_BOTTOM
  ].join('\n');
}

function wrapItem(item) {
  const lines = [];
  let line = ITEM_PREFIX;
  for (const word of item.split(/\s+/)) {
    if (line.length + word.length > LINE_WIDTH) {
      lines.push(line);
      line = ITEM_CONTINUATION;
    }
    line += `${line.endsWith(' ') ? '' : ' '}${word}`;
  }
  lines.push(line);
  return lines;
}

function sectionLines({ title, items }) {
  const lines = [BOX_TOP, `╰╮ _${CATEGORY_EMOJI[title] || CATEGORY_EMOJI.OUTROS}${title}_`, BOX_TOP];
  for (const item of items) lines.push(...wrapItem(item));
  lines.push(BOX_BOTTOM);
  return lines;
}

export function renderMenu({ botName, ownerName = 'Dono', userName, time, ping, sections, navigation }) {
  const visible = sections.filter(section => section.items.length);
  const blocks = visible.map(sectionLines);
  if (!blocks.length && navigation?.length) blocks.push(sectionLines({ title: 'MENUS', items: navigation }));

  const top = header({ botName, ownerName, userName, time, ping });
  if (!blocks.length) return top;

  const body = [];
  for (const block of blocks) {
    if (body.length) body.push('');
    body.push(...block);
  }
  return [top, '', ...body].join('\n');
}

/** Gera listas categorizadas pelo registro para o menu refletir os comandos ativos. */
export function commandSections(registry, scope, prefix) {
  const grouped = new Map();
  for (const entry of registry.list) {
    if (entry.scope !== scope || MENU_COMMANDS.has(entry.name) || entry.aliases.some(alias => MENU_COMMANDS.has(alias))) {
      continue;
    }
    const category = COMMAND_CATEGORIES[entry.name] || (scope === 'member' ? 'UTILIDADES' : 'OUTROS');
    if (!grouped.has(category)) grouped.set(category, []);
    grouped.get(category).push(commandLabel(entry, prefix));
  }

  const order = CATEGORY_ORDER[scope] || [];
  return [...grouped.entries()]
    .sort(([a], [b]) => {
      const aIndex = order.indexOf(a);
      const bIndex = order.indexOf(b);
      return (aIndex < 0 ? order.length : aIndex) - (bIndex < 0 ? order.length : bIndex);
    })
    .map(([title, items]) => ({ title, items }));
}

export function commandItems(registry, scope, prefix) {
  return commandSections(registry, scope, prefix).flatMap(section => section.items);
}

export default { renderMenu, commandItems, commandSections, menuDetails };
