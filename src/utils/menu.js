function section(title, items) {
  return [`┌─「 *${title}* 」`, ...items.map(item => `│  ${item}`), '└────────────'];
}

export function renderMenu({ botName, userName, sections }) {
  const body = sections
    .filter(item => item.items.length)
    .flatMap((item, index) => [...(index ? [''] : []), ...section(item.title, item.items)])
    .join('\n');
  return [
    `🤖 *${botName}*`,
    `Olá, *${userName}*!`,
    '━━━━━━━━━━━━━━━━━━',
    body,
    '━━━━━━━━━━━━━━━━━━'
  ].filter(Boolean).join('\n');
}

/** Gera a lista diretamente do registro para manter o menu sincronizado. */
export function commandItems(registry, scope, prefix) {
  const menuCommands = new Set(['menu', 'menumemb', 'menuadm', 'menudono']);
  return registry.list
    .filter(entry => entry.scope === scope)
    .filter(entry => !menuCommands.has(entry.name) && !entry.aliases.includes('menu'))
    .map(entry => `${prefix}${entry.name}`);
}

export default { renderMenu, commandItems };
