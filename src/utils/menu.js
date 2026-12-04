const TOP = '╭━━━';
const BOTTOM = '╰━━━━━━━━━━━━━━━━━━━━━━';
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
  delete: 'INFORMAÇÕES DO GRUPO',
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
  addowner: 'DONOS',
  delowner: 'DONOS',
  image: 'IMAGENS',
  stats: 'SISTEMA',
  logs: 'SISTEMA',
  restart: 'SISTEMA',
  logout: 'SISTEMA'
};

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

function box(title, lines) {
  return [`${TOP}〔 ${title} 〕`, ...lines.map(line => `┃ ${line}`), BOTTOM].join('\n');
}

export function renderMenu({
  botName, ownerName = 'Dono', userName, time, ping, prefix, totalCommands, sections
}) {
  const headerLines = [
    `👤 ${userName || 'Usuário'} · 🕐 ${time || formatTime()}`,
    `📡 ${ping || '—'}${prefix ? ` · 🔑 ${prefix}` : ''}`
  ];
  const blocks = [box(`🌸 *${botName || 'WaBot'}* _by ${ownerName}_`, headerLines)];

  for (const section of sections.filter(item => item.items.length)) {
    const emoji = CATEGORY_EMOJI[section.title] || CATEGORY_EMOJI.OUTROS;
    blocks.push(box(`${emoji} *${section.title}*`, section.items.map(item => `⤷ ${item}`)));
  }

  if (totalCommands) {
    blocks.push(box('🧩 *TOTAL*', [`${totalCommands} comandos disponíveis`]));
  }

  return blocks.join('\n\n');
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
    .map(([title, items]) => ({ title, items }));
}

/** Todos os escopos, mesclando categorias de mesmo nome (menu principal). */
export function allSections(registry, prefix) {
  const merged = new Map();
  for (const scope of ['member', 'admin', 'owner']) {
    for (const section of commandSections(registry, scope, prefix)) {
      if (!merged.has(section.title)) merged.set(section.title, []);
      merged.get(section.title).push(...section.items);
    }
  }
  return [...merged.entries()].map(([title, items]) => ({ title, items }));
}

export function commandItems(registry, scope, prefix) {
  return commandSections(registry, scope, prefix).flatMap(section => section.items);
}

export default { renderMenu, commandItems, commandSections, allSections, menuDetails };
