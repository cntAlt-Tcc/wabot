import 'dotenv/config';

function trimTrailingSlash(value) {
  return (value || '').replace(/\/+$/, '');
}

function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

const config = {
  port: Number(process.env.PORT || 3000),
  publicUrl: trimTrailingSlash(process.env.CONFIG_PUBLIC_URL),
  panel: {
    password: process.env.CONFIG_PANEL_PASSWORD || '',
    secret: process.env.CONFIG_SESSION_SECRET || process.env.CONFIG_PANEL_PASSWORD || ''
  },
  storage: {
    apiUrl: trimTrailingSlash(process.env.CONFIG_STORAGE_API_URL || 'https://apifile.netlify.app'),
    username: process.env.CONFIG_STORAGE_USERNAME?.trim(),
    password: process.env.CONFIG_STORAGE_PASSWORD?.trim(),
    // Toda a persistência do bot vive nesta pasta remota (o disco do Render é efêmero).
    root: trimTrailingSlash(process.env.CONFIG_STORAGE_ROOT || '/wabot'),
    timeoutMs: Number(process.env.CONFIG_STORAGE_TIMEOUT_MS || 15000)
  },
  cupula: {
    baseUrl: trimTrailingSlash(process.env.CONFIG_CUPULA_URL || 'https://cupula.online'),
    autoStartMin: Math.min(30, Math.max(1, Number(process.env.CONFIG_CUPULA_AUTOSTART || 30)))
  },
  defaults: {
    botName: process.env.CONFIG_BOT_NAME?.trim() || 'WaBot',
    ownerName: process.env.CONFIG_OWNER_NAME?.trim() || 'Dono',
    prefix: process.env.CONFIG_PREFIX?.trim() || '/',
    ownerNumber: onlyDigits(process.env.CONFIG_OWNER_NUMBER)
  }
};

function validateConfig() {
  const missing = [];
  if (!config.storage.username) missing.push('CONFIG_STORAGE_USERNAME');
  if (!config.storage.password) missing.push('CONFIG_STORAGE_PASSWORD');
  if (!config.panel.password) missing.push('CONFIG_PANEL_PASSWORD');

  if (missing.length > 0) {
    throw new Error(`Variáveis de ambiente ausentes: ${missing.join(', ')}`);
  }
  if (config.panel.password.length < 8) {
    throw new Error('CONFIG_PANEL_PASSWORD precisa ter pelo menos 8 caracteres');
  }
}

export { config, validateConfig, onlyDigits };
export default config;
