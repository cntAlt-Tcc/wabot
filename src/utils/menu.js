const LINE = '╰─┈┈┈┈┈◜❁◞┈┈┈┈┈─╯';

function header(botName, userName) {
  return `╭┈⊰ 🌸 『 *${botName}* 』\n┊Olá, *${userName}*!\n${LINE}`;
}

function section(title, items) {
  const lines = items.map(item => `┊•.̇𖥨֗🍓⭟${item}`);
  return `╭┈❪🍧ฺꕸ▸ *${title}*\n┊\n${lines.join('\n')}\n${LINE}`;
}

/** Moldura igual à do bot de referência (nazu-bot). */
export function renderMenu({ botName, userName, sections }) {
  const body = sections
    .filter(item => item.items.length)
    .map(item => section(item.title, item.items))
    .join('\n\n');
  return `‎‎‎‎‎‎‎\n${header(botName, userName)}\n\n${body}\n`;
}

/** Itens de comando a partir do registro, para o menu não sair de sincronia. */
export function commandItems(registry, scope, prefix) {
  return registry.list
    .filter(entry => entry.scope === scope)
    .filter(entry => !entry.aliases.includes('menu'))
    .map(entry => `${prefix}${entry.name}`);
}

export default { renderMenu, commandItems };
