const BOX_TOP = '╭━─━─────────────━─━╮';
const BOX_BOTTOM = '╰━─━─────────────━─━╯';
const HEADER_WIDTH = 19;
const MENU_COMMANDS = new Set(['menu', 'menumemb', 'menuadm', 'menudono']);

const CATEGORY_ORDER = {
  member: ['BÁSICO', 'MÍDIA E FIGURINHAS', 'UTILIDADES', 'ESTATÍSTICAS'],
  admin: [
    'GERENCIAMENTO DE MEMBROS', 'MODERAÇÃO', 'CONTROLE DO GRUPO', 'RESPOSTAS AUTOMÁTICAS',
    'CONFIGURAÇÃO DO GRUPO', 'IMAGENS DE ENTRADA E SAÍDA', 'INFORMAÇÕES DO GRUPO', 'MÍDIA DO GRUPO'
  ],
  owner: ['PERSONALIZAÇÃO', 'WHATSAPP', 'DONOS', 'IMAGENS', 'SISTEMA']
};

const CATEGORY_EMOJI = {
  'BÁSICO': '🩸',
  'MÍDIA E FIGURINHAS': '🎨',
  'UTILIDADES': '🧰',
  'ESTATÍSTICAS': '📊',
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
  'OUTROS': '📦'
};

const CATEGORY_SUBTITLE = {
  'BÁSICO': 'Info',
  'MÍDIA E FIGURINHAS': 'Mídia',
  'UTILIDADES': 'Tools',
  'ESTATÍSTICAS': 'Stats',
  'GERENCIAMENTO DE MEMBROS': 'Membros',
  'MODERAÇÃO': 'Punições',
  'CONTROLE DO GRUPO': 'Regras',
  'RESPOSTAS AUTOMÁTICAS': 'Auto',
  'CONFIGURAÇÃO DO GRUPO': 'Config',
  'IMAGENS DE ENTRADA E SAÍDA': 'Imagens',
  'INFORMAÇÕES DO GRUPO': 'Info',
  'MÍDIA DO GRUPO': 'Mídia',
  'PERSONALIZAÇÃO': 'Sync',
  'WHATSAPP': 'Config',
  'DONOS': 'Donos',
  'IMAGENS': 'Imagens',
  'SISTEMA': 'Sistema',
  'OUTROS': 'Outros'
};

const COMMAND_CATEGORIES = {
  ping: 'BÁSICO',
  id: 'BÁSICO',
  perfil: 'BÁSICO',
  menu: 'BÁSICO',
  afk: 'UTILIDADES',
  poll: 'UTILIDADES',
  qr: 'UTILIDADES',
  warns: 'UTILIDADES',
  topcmd: 'ESTATÍSTICAS',
  sticker: 'MÍDIA E FIGURINHAS',
  toimage: 'MÍDIA E FIGURINHAS',
  smeme: 'MÍDIA E FIGURINHAS',
  flipsticker: 'MÍDIA E FIGURINHAS',
  revelar: 'MÍDIA E FIGURINHAS',
  antilink: 'CONTROLE DO GRUPO',
  onlyadmin: 'CONTROLE DO GRUPO',
  groupmode: 'CONTROLE DO GRUPO',
  welcome: 'CONTROLE DO GRUPO',
  regras: 'CONTROLE DO GRUPO',
  welcomeimage: 'IMAGENS DE ENTRADA E SAÍDA',
  leaveimage: 'IMAGENS DE ENTRADA E SAÍDA',
  removewelcomeimage: 'IMAGENS DE ENTRADA E SAÍDA',
  removeleaveimage: 'IMAGENS DE ENTRADA E SAÍDA',
  autoreply: 'RESPOSTAS AUTOMÁTICAS',
  antidelete: 'RESPOSTAS AUTOMÁTICAS',
  setgroupname: 'CONFIGURAÇÃO DO GRUPO',
  setgroupdesc: 'CONFIGURAÇÃO DO GRUPO',
  groupinfo: 'INFORMAÇÕES DO GRUPO',
  link: 'INFORMAÇÕES DO GRUPO',
  resetlink: 'INFORMAÇÕES DO GRUPO',
  delete: 'MODERAÇÃO',
  tagall: 'GERENCIAMENTO DE MEMBROS',
  hidetag: 'GERENCIAMENTO DE MEMBROS',
  sorteio: 'GERENCIAMENTO DE MEMBROS',
  mute: 'GERENCIAMENTO DE MEMBROS',
  unmute: 'GERENCIAMENTO DE MEMBROS',
  ban: 'GERENCIAMENTO DE MEMBROS',
  promote: 'GERENCIAMENTO DE MEMBROS',
  demote: 'GERENCIAMENTO DE MEMBROS',
  add: 'GERENCIAMENTO DE MEMBROS',
  warn: 'MODERAÇÃO',
  unwarn: 'MODERAÇÃO',
  antiflood: 'MODERAÇÃO',
  setgrouppic: 'MÍDIA DO GRUPO',
  setprefix: 'PERSONALIZAÇÃO',
  setname: 'PERSONALIZAÇÃO',
  selfmode: 'PERSONALIZAÇÃO',
  autoread: 'WHATSAPP',
  block: 'WHATSAPP',
  unblock: 'WHATSAPP',
  groups: 'WHATSAPP',
  poststatus: 'WHATSAPP',
  boton: 'WHATSAPP',
  botoff: 'WHATSAPP',
  addowner: 'DONOS',
  delowner: 'DONOS',
  fotomenu: 'IMAGENS',
  stats: 'SISTEMA',
  logs: 'SISTEMA',
  restart: 'SISTEMA',
  logout: 'SISTEMA'
};

const CATEGORY_ITEM_ORDER = {
  'MODERAÇÃO': ['warn', 'unwarn', 'delete', 'antiflood'],
  'IMAGENS DE ENTRADA E SAÍDA': ['wcfoto', 'fotosaiu', 'rmfotobv', 'rmfotosaiu']
};

function itemName(label) {
  return label.replace(/^[^a-zA-Z]+/, '').split(/[\s\[]/)[0].toLowerCase();
}

function sortItems(items, category) {
  const order = CATEGORY_ITEM_ORDER[category];
  if (!order) return items;
  const rank = label => {
    const index = order.indexOf(itemName(label));
    return index < 0 ? order.length : index;
  };
  return [...items].sort((a, b) => rank(a) - rank(b));
}

function commandLabel(entry, prefix) {
  return entry.usage ? entry.usage.replaceAll('{prefix}', prefix) : `${prefix}${entry.name}`;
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
  if (!Number.isFinite(seconds) || seconds <= 0) return '—';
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
    centered(`_${time || formatTime()} / ${userName || 'Usuário'} / Ping: ${ping || '—'}_`),
    BOX_BOTTOM
  ].join('\n');
}

function sectionBlock({ title, items }) {
  const emoji = CATEGORY_EMOJI[title] || CATEGORY_EMOJI.OUTROS;
  const subtitle = CATEGORY_SUBTITLE[title] || 'Comandos';
  return [
    BOX_TOP,
    `╰╮ _${emoji}${title} / ${subtitle}_`,
    BOX_TOP,
    ...items.map(item => `┃⤷ ${item}`),
    BOX_BOTTOM
  ].join('\n');
}

/** Menu principal: cabeçalho + linha com os três submenus. */
export function renderMainMenu({ prefix = '/', ...details }) {
  const links = ['menudono', 'menumemb', 'menuadm'].map(name => `${prefix}${name}`).join(' | ');
  return [header(details), '', '', [BOX_TOP, `┃${links}`, BOX_BOTTOM].join('\n')].join('\n');
}

/** Submenus: um bloco por categoria, sem atalhos de menu. */
export function renderMenu({ sections, ...details }) {
  const blocks = sections.filter(section => section.items.length).map(sectionBlock);
  return [header(details), ...blocks].join('\n\n');
}

/** Lista categorizada do escopo; o menu acompanha o registro de comandos. */
export function commandSections(registry, scope, prefix) {
  const grouped = new Map();
  for (const entry of registry.list) {
    if (entry.scope !== scope) continue;
    if (MENU_COMMANDS.has(entry.name) || entry.aliases.some(alias => MENU_COMMANDS.has(alias))) continue;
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
    .map(([title, items]) => ({ title, items: sortItems(items, title) }));
}

export function commandItems(registry, scope, prefix) {
  return commandSections(registry, scope, prefix).flatMap(section => section.items);
}

export default { renderMenu, renderMainMenu, commandItems, commandSections, menuDetails };
