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

/** Reação é enfeite: se o WhatsApp recusar, o comando continua normalmente. */
async function safeReact(context, emoji) {
  try {
    await context.react?.(emoji);
  } catch {
    // sem reação
  }
}

/**
 * Executa o comando cujo alias foi digitado. Devolve `null` quando a mensagem
 * não é um comando, para o chamador seguir com os outros middlewares.
 *
 * Comandos marcados com `slow: true` (figurinha, mídia, ffmpeg) reagem à
 * mensagem: ⏱️ ao começar, ✅ quando termina e ⚠️ quando falha (ou quando falta
 * permissão). O WhatsApp troca a reação anterior, então o usuário vê o relógio
 * virar check. Comando rápido não reage — seria só ruído.
 */
export async function dispatchCommand({ text, registry, context, logger }) {
  const parsed = parseCommand(text, context.prefix);
  if (!parsed) return null;

  const entry = registry.byAlias.get(parsed.alias);
  if (!entry) return null;

  const slow = Boolean(entry.slow);
  if (slow) await safeReact(context, '⏱️');

  const permission = checkPermission(entry, context);
  if (!permission.allowed) {
    await context.reply(`⚠️ ${permission.reason}`);
    if (slow) await safeReact(context, '⚠️');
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
    if (slow) {
      // O handler avisa pelo `context.fail()`/`warn()` quando respondeu com erro
      // sem lançar exceção (ex.: ".figu" sem mídia na mensagem).
      const reaction = context.result?.failed ? '❌' : context.result?.warning ? '⚠️' : '✅';
      await safeReact(context, reaction);
    }
    return {
      command: entry.name,
      allowed: true,
      failed: Boolean(context.result?.failed)
    };
  } catch (error) {
    logger.error(`Falha no comando ${entry.name}: ${error.message}`);
    await context.reply(`❌ Erro ao executar *${entry.name}*: ${error.message}`);
    if (slow) await safeReact(context, '⚠️');
    return { command: entry.name, allowed: true, error };
  }
}

export default dispatchCommand;
