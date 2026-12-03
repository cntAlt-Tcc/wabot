import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import logger from './logger.js';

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

  for (const scope of scopes) {
    if (!SCOPES.includes(scope)) {
      logger.warn(`Pasta de comandos ignorada (escopo inválido): ${scope}`);
      continue;
    }

    const files = (await readdir(path.join(dir, scope), { withFileTypes: true }))
      .filter(item => item.isFile() && item.name.endsWith('.js'))
      .map(item => item.name)
      .sort();

    for (const file of files) {
      const fullPath = path.join(dir, scope, file);
      try {
        const module = await import(pathToFileURL(fullPath).href);
        const command = module.default;
        if (!command?.name || typeof command.handle !== 'function') {
          throw new Error('export default precisa ter { name, handle }');
        }
        const entry = toEntry(command, scope, path.relative(process.cwd(), fullPath));
        const duplicate = entry.aliases.find(alias => registry.byAlias.has(alias));
        if (duplicate) throw new Error(`alias duplicado: "${duplicate}"`);
        for (const alias of entry.aliases) registry.byAlias.set(alias, entry);
        registry.byName.set(entry.name, entry);
        registry.list.push(entry);
      } catch (error) {
        registry.errors.push({ file: `${scope}/${file}`, message: error.message });
        logger.error(`Comando inválido ${scope}/${file}: ${error.message}`);
      }
    }
  }

  logger.info(`Comandos carregados: ${registry.list.length} (${registry.errors.length} com erro)`);
  return registry;
}

export function commandsByScope(registry) {
  const grouped = { member: [], admin: [], owner: [] };
  for (const entry of registry.list) grouped[entry.scope].push(entry);
  return grouped;
}

export default loadCommands;
