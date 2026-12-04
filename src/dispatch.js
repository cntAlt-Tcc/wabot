export function parseCommand(text, prefix) {
  if (typeof text !== 'string' || !prefix) return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith(prefix)) return null;

  const withoutPrefix = trimmed.slice(prefix.length).trim();
  if (!withoutPrefix) return null;

  const [rawAlias, ...rest] = withoutPrefix.split(/\s+/);
  return {
    alias: rawAlias.toLowerCase(),
    args: rest,
    fullArgs: rest.join(' ').trim()
  };
}

export function checkPermission(entry, context) {
  if (entry.scope === 'owner' && !context.isOwner) {
    return { allowed: false, reason: 'Este comando é exclusivo do dono do bot.' };
  }
  if (entry.scope === 'admin' && !context.isOwner) {
    if (!context.isGroup) return { allowed: false, reason: 'Este comando só funciona em grupos.' };
    if (!context.isAdmin) return { allowed: false, reason: 'Este comando exige ser administrador do grupo.' };
  }
  if (entry.adminOnly && !context.isOwner && !context.isAdmin) {
    return { allowed: false, reason: 'Este comando exige ser administrador.' };
  }
  if (entry.groupOnly && !context.isGroup) {
    return { allowed: false, reason: 'Este comando só funciona em grupos.' };
  }
  return { allowed: true };
}

/**
 * Executa o comando cujo alias foi digitado. Devolve `null` quando a mensagem
 * não é um comando, para o chamador seguir com os outros middlewares.
 */
export async function dispatchCommand({ text, registry, context, logger }) {
  const parsed = parseCommand(text, context.prefix);
  if (!parsed) return null;

  const entry = registry.byAlias.get(parsed.alias);
  if (!entry) return null;

  const permission = checkPermission(entry, context);
  if (!permission.allowed) {
    await context.reply(`⚠️ ${permission.reason}`);
    return { command: entry.name, allowed: false };
  }

  try {
    await entry.handle({
      ...context,
      args: parsed.args,
      fullArgs: parsed.fullArgs,
      commandAlias: parsed.alias,
      commandName: entry.name
    });
    return { command: entry.name, allowed: true };
  } catch (error) {
    logger.error(`Falha no comando ${entry.name}: ${error.message}`);
    await context.reply(`❌ Erro ao executar *${entry.name}*: ${error.message}`);
    return { command: entry.name, allowed: true, error };
  }
}

export default dispatchCommand;
