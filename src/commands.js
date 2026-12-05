import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import logger from './logger.js';
import { createProgressReporter } from './utils/progress.js';

export const SCOPES = ['member', 'admin', 'owner'];

const defaultDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'commands');

function toEntry(command, scope, file) {
  const aliases = [...new Set([command.name, ...(command.commands || [])].filter(Boolean))].map(alias => String(alias).toLowerCase());
  return {
    name: command.name,
    aliases,
    description: command.description || '',
    usage: command.usage || '',
    scope,
    groupOnly: Boolean(command.groupOnly),
    adminOnly: Boolean(command.adminOnly),
    slow: Boolean(command.slow),
    handle: command.handle,
    file
  };
}

/**
 * Carrega `src/commands/<escopo>/*.js`. O escopo vem da pasta: é o que define a
 * permissão, então o comando não precisa repetir a checagem.
 */
export async function loadCommands(dir = defaultDir) {
  const registry = { list: [], byAlias: new Map(), byName: new Map(), errors: [] };

  let scopes = [];
  try {
    scopes = (await readdir(dir, { withFileTypes: true })).filter(item => item.isDirectory()).map(item => item.name);
  } catch (error) {
    logger.warn(`Pasta de comandos não encontrada (${dir}): ${error.message}`);
    return registry;
  }

  const jobs = [];
  for (const scope of scopes) {
    if (!SCOPES.includes(scope)) {
      logger.warn(`Pasta de comandos ignorada (escopo inválido): ${scope}`);
      continue;
    }
    const files = (await readdir(path.join(dir, scope), { withFileTypes: true }))
      .filter(item => item.isFile() && item.name.endsWith('.js'))
      .map(item => item.name)
      .sort();
    for (const file of files) jobs.push({ scope, file });
  }

  // Importar em paralelo: com dezenas de comandos, um a um atrasa a primeira
  // mensagem depois de conectar. Promise.all preserva a ordem dos jobs.
  const total = jobs.length;
  logger.info(`Carregando comandos... (${total} arquivos)`);
  let done = 0;
  const report = createProgressReporter(total, line => logger.info(line));
  report(0);

  const loaded = await Promise.all(jobs.map(async ({ scope, file }) => {
    const fullPath = path.join(dir, scope, file);
    try {
      // O sufixo só existe depois de um reload: sem ele o Node devolve o
      // módulo já importado e recarregar não mudaria nada.
      const suffix = reloadCounter ? `?r=${reloadCounter}` : '';
      const module = await import(`${pathToFileURL(fullPath).href}${suffix}`);
      const command = module.default;
      if (!command?.name || typeof command.handle !== 'function') {
        throw new Error('export default precisa ter { name, handle }');
      }
      return { entry: toEntry(command, scope, path.relative(process.cwd(), fullPath)) };
    } catch (error) {
      return { error: { file: `${scope}/${file}`, message: error.message } };
    } finally {
      done += 1;
      report(done);
    }
  }));

  for (const item of loaded) {
    if (item.error) {
      registry.errors.push(item.error);
      logger.error(`Comando inválido ${item.error.file}: ${item.error.message}`);
      continue;
    }
    const entry = item.entry;
    const duplicate = entry.aliases.find(alias => registry.byAlias.has(alias));
    if (duplicate) {
      const error = { file: entry.file, message: `alias duplicado: "${duplicate}"` };
      registry.errors.push(error);
      logger.error(`Comando inválido ${error.file}: ${error.message}`);
      continue;
    }
    for (const alias of entry.aliases) registry.byAlias.set(alias, entry);
    registry.byName.set(entry.name, entry);
    registry.list.push(entry);
  }

  logger.info(`Comandos carregados: ${registry.list.length} (${registry.errors.length} com erro)`);
  return registry;
}

let registryPromise;
let reloadCounter = 0;

/** Registro memoizado e compartilhado: aquece no boot e não recarrega por mensagem. */
export function getRegistry(dir = defaultDir) {
  if (!registryPromise) registryPromise = loadCommands(dir);
  return registryPromise;
}

/** Recarrega os comandos do disco (usado pela ferramenta do painel). */
export async function reloadRegistry(dir = defaultDir) {
  registryPromise = undefined;
  reloadCounter += 1;
  return getRegistry(dir);
}

export function commandsByScope(registry) {
  const grouped = { member: [], admin: [], owner: [] };
  for (const entry of registry.list) grouped[entry.scope].push(entry);
  return grouped;
}

export default loadCommands;
