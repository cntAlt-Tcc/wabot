import { createDocument } from './document.js';

const document = createDocument('stats/commands.json', () => ({
  total: 0,
  commands: {},
  users: {},
  since: new Date().toISOString()
}));

/** Contador de uso por comando e por usuário, para o `topcmd` e o `perfil`. */
export function trackCommand(name, userNumber) {
  if (!name) return Promise.resolve();
  return document.update(current => {
    current.total = (current.total || 0) + 1;
    if (!current.commands) current.commands = {};
    if (!current.users) current.users = {};
    const entry = current.commands[name] || { count: 0, lastUsed: null };
    entry.count += 1;
    entry.lastUsed = new Date().toISOString();
    current.commands[name] = entry;
    if (userNumber) current.users[userNumber] = (current.users[userNumber] || 0) + 1;
  }).catch(() => {});
}

export async function commandStats() {
  const data = await document.read();
  const commands = Object.entries(data.commands || {})
    .map(([name, info]) => ({ name, count: info.count || 0, lastUsed: info.lastUsed }))
    .sort((a, b) => b.count - a.count);
  const users = Object.entries(data.users || {})
    .map(([number, count]) => ({ number, count }))
    .sort((a, b) => b.count - a.count);
  return { total: data.total || 0, commands, users };
}

export async function userCommandCount(number) {
  const { users } = await commandStats();
  return users.find(user => user.number === String(number))?.count || 0;
}

export async function flushStats() {
  return document.flush();
}

export default { trackCommand, commandStats, userCommandCount, flushStats };
