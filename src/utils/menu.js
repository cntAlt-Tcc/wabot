const BOX_TOP = '╭━─━─────────────━─━╮';
const BOX_BOTTOM = '╰━─━─────────────━─━╯';
const HEADER_WIDTH = 19;
const MENU_COMMANDS = new Set(['menu', 'menumemb', 'menuadm', 'menudono']);

const CATEGORY_ORDER = {
  member: ['Básico', 'Mídia', 'Utilidades', 'Estatísticas'],
  admin: [
    'Gerenciamento', 'Salas', 'Moderação', 'Controle', 'Respostas',
    'Configuração', 'Entrada e saída', 'Informações', 'Foto do grupo'
  ],
  owner: ['Personalização', 'WhatsApp', 'Donos', 'Salas', 'Imagens', 'Sistema']
};

const CATEGORY_EMOJI = {
  'Básico': '🩸',
  'Mídia': '🎨',
  'Utilidades': '🧰',
  'Estatísticas': '📊',
  'Gerenciamento': '👥',
  'Moderação': '⚠️',
  'Controle': '🔒',
  'Respostas': '🤖',
  'Configuração': '⚙️',
  'Entrada e saída': '🖼️',
  'Informações': 'ℹ️',
  'Foto do grupo': '📷',
  'Personalização': '🩸',
  'WhatsApp': '💬',
  'Donos': '👑',
  'Salas': '🎮',
  'Imagens': '🖼️',
  'Sistema': '🛠️',
  'Outros': '📦'
};

const CATEGORY_SUBTITLE = {
  'Básico': 'Info',
  'Mídia': 'Figurinhas',
  'Utilidades': 'Extras',
  'Estatísticas': 'Ranking',
  'Gerenciamento': 'Membros',
  'Moderação': 'Punições',
  'Controle': 'Grupo',
  'Respostas': 'Automáticas',
  'Configuração': 'Grupo',
  'Entrada e saída': 'Imagens',
  'Informações': 'Grupo',
  'Foto do grupo': 'Grupo',
  'Personalização': 'Sync',
  'WhatsApp': 'Config',
  'Donos': 'Dono',
  'Salas': 'Cúpula',
  'Imagens': 'Menu',
  'Sistema': 'Bot',
  'Outros': 'Extras'
};

const COMMAND_CATEGORIES = {
  ping: 'Básico',
  id: 'Básico',
  perfil: 'Básico',
  menu: 'Básico',
  afk: 'Utilidades',
  figucomaudio: 'Mídia',
  poll: 'Utilidades',
  qr: 'Utilidades',
  warns: 'Utilidades',
  topcmd: 'Estatísticas',
  sticker: 'Mídia',
  toimage: 'Mídia',
  smeme: 'Mídia',
  flipsticker: 'Mídia',
  revelar: 'Mídia',
  antilink: 'Controle',
  onlyadmin: 'Controle',
  groupmode: 'Controle',
  welcome: 'Controle',
  bvon: 'Entrada e saída',
  bvoff: 'Entrada e saída',
  bvtexto: 'Entrada e saída',
  saidaon: 'Entrada e saída',
  saidaoff: 'Entrada e saída',
  saidatexto: 'Entrada e saída',
  regras: 'Controle',
  welcomeimage: 'Entrada e saída',
  leaveimage: 'Entrada e saída',
  removewelcomeimage: 'Entrada e saída',
  removeleaveimage: 'Entrada e saída',
  autoreply: 'Respostas',
  antidelete: 'Respostas',
  setgroupname: 'Configuração',
  setgroupdesc: 'Configuração',
  groupinfo: 'Informações',
  link: 'Informações',
  resetlink: 'Informações',
  delete: 'Moderação',
  tagall: 'Gerenciamento',
  hidetag: 'Gerenciamento',
  sorteio: 'Gerenciamento',
  mute: 'Gerenciamento',
  unmute: 'Gerenciamento',
  ban: 'Gerenciamento',
  promote: 'Gerenciamento',
  demote: 'Gerenciamento',
  add: 'Gerenciamento',
  warn: 'Moderação',
  unwarn: 'Moderação',
  antiflood: 'Moderação',
  setgrouppic: 'Foto do grupo',
  setprefix: 'Personalização',
  setname: 'Personalização',
  selfmode: 'Personalização',
  autoread: 'WhatsApp',
  block: 'WhatsApp',
  unblock: 'WhatsApp',
  groups: 'WhatsApp',
  poststatus: 'WhatsApp',
  boton: 'WhatsApp',
  botoff: 'WhatsApp',
  setdono: 'Donos',
  addowner: 'Donos',
  delowner: 'Donos',
  menusalas: 'Salas',
  sala: 'Salas',
  go: 'Salas',
  statussala: 'Salas',
  jogadores: 'Salas',
  kick: 'Salas',
  resultado: 'Salas',
  encerrar: 'Salas',
  saldosalas: 'Salas',
  ffapikey: 'Salas',
  setlogsalas: 'Salas',
  fotomenu: 'Imagens',
  stats: 'Sistema',
  logs: 'Sistema',
  restart: 'Sistema',
  logout: 'Sistema'
};

const CATEGORY_ITEM_ORDER = {
  'Salas': ['menusalas', 'sala', 'go', 'statussala', 'jogadores', 'kick', 'resultado', 'encerrar', 'saldosalas', 'ffapikey', 'setlogsalas'],
  'Moderação': ['warn', 'unwarn', 'delete', 'antiflood'],
  'Entrada e saída': [
    'bvon', 'bvoff', 'bvtexto', 'wcfoto', 'saidaon', 'saidaoff', 'saidatexto', 'fotosaiu', 'rmfotobv', 'rmfotosaiu'
  ]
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
  return [header(details), [BOX_TOP, `┃${links}`, BOX_BOTTOM].join('\n')].join('\n');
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
    const category = COMMAND_CATEGORIES[entry.name] || (scope === 'member' ? 'Utilidades' : 'Outros');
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
