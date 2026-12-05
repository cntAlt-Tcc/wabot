import config, { onlyDigits } from './config.js';
import { createDocument } from './utils/document.js';
import logger from './logger.js';

const document = createDocument('config.json', () => ({
  botName: config.defaults.botName,
  ownerName: config.defaults.ownerName,
  prefix: config.defaults.prefix,
  ownerNumbers: config.defaults.ownerNumber ? [config.defaults.ownerNumber] : [],
  ownerLids: [],
  selfMode: false,
  readMessages: false,
  botEnabled: true,
  createdAt: new Date().toISOString()
}));

function clampAutoStart(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return config.cupula.autoStartMin;
  return Math.min(30, Math.max(1, Math.round(number)));
}

function normalizeNumber(value) {
  return onlyDigits(value);
}

function normalizeList(list) {
  return [...new Set((list || []).map(normalizeNumber).filter(Boolean))];
}

async function readSettings() {
  const stored = await document.read();
  return {
    botName: stored.botName || config.defaults.botName,
    ownerName: stored.ownerName || config.defaults.ownerName,
    prefix: stored.prefix || config.defaults.prefix,
    // O dono definido no ambiente (.env) sempre conta, mesmo que o painel mude a lista.
    ownerNumbers: normalizeList([...(stored.ownerNumbers || []), config.defaults.ownerNumber]),
    ownerLids: normalizeList(stored.ownerLids),
    selfMode: Boolean(stored.selfMode),
    readMessages: Boolean(stored.readMessages),
    botEnabled: stored.botEnabled !== false,
    cupulaApiKey: String(stored.cupulaApiKey || ''),
    cupulaLogGroup: String(stored.cupulaLogGroup || ''),
    // O padrão antigo era 30 min; quem nunca mexeu passa a usar 5 min.
    cupulaAutoStartMin: stored.cupulaAutoStartMigrated
      ? clampAutoStart(stored.cupulaAutoStartMin)
      : clampAutoStart(config.cupula.autoStartMin),
    createdAt: stored.createdAt
  };
}

async function updateSettings(mutator) {
  const result = await document.update(current => {
    const merged = {
      botName: current.botName || config.defaults.botName,
      ownerName: current.ownerName || config.defaults.ownerName,
      prefix: current.prefix || config.defaults.prefix,
      ownerNumbers: normalizeList(current.ownerNumbers),
      ownerLids: normalizeList(current.ownerLids),
      selfMode: Boolean(current.selfMode),
      readMessages: Boolean(current.readMessages),
      botEnabled: current.botEnabled !== false,
      cupulaApiKey: String(current.cupulaApiKey || ''),
      cupulaLogGroup: String(current.cupulaLogGroup || ''),
      cupulaAutoStartMin: clampAutoStart(
        current.cupulaAutoStartMigrated ? current.cupulaAutoStartMin : config.cupula.autoStartMin
      ),
      cupulaAutoStartMigrated: true,
      createdAt: current.createdAt || new Date().toISOString()
    };
    const output = mutator(merged) || merged;
    Object.assign(current, {
      botName: output.botName,
      ownerName: output.ownerName,
      prefix: output.prefix,
      ownerNumbers: normalizeList(output.ownerNumbers),
      ownerLids: normalizeList(output.ownerLids),
      selfMode: Boolean(output.selfMode),
      readMessages: Boolean(output.readMessages),
      botEnabled: output.botEnabled !== false,
      cupulaApiKey: String(output.cupulaApiKey || ''),
      cupulaLogGroup: String(output.cupulaLogGroup || ''),
      cupulaAutoStartMin: clampAutoStart(output.cupulaAutoStartMin),
      cupulaAutoStartMigrated: true,
      createdAt: output.createdAt,
      updatedAt: new Date().toISOString()
    });
  });
  logger.info(`Configuração atualizada: prefix="${result.prefix}" donos=${result.ownerNumbers.join(',') || 'nenhum'}`);
  return result;
}

async function isOwner(number) {
  const settings = await readSettings();
  return settings.ownerNumbers.includes(normalizeNumber(number));
}

async function flushSettings() {
  return document.flush();
}

export { readSettings, updateSettings, isOwner, normalizeNumber, normalizeList, flushSettings };
export default { readSettings, updateSettings, isOwner };
