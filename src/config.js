import 'dotenv/config';

function trimTrailingSlash(value) {
  return (value || '').replace(/\/+$/, '');
}

function onlyDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

// A apifile morreu: se a env antiga continuar no Render, o bot ignoraria a troca
// e tentaria um host que não existe mais.
function storageApiUrl() {
  const raw = trimTrailingSlash(process.env.CONFIG_STORAGE_API_URL || '');
  if (!raw || /apifile\.netlify\.app/i.test(raw)) return 'https://vsync-datacenter.onrender.com';
  return raw;
}

const config = {
  port: Number(process.env.PORT || 3000),
  publicUrl: trimTrailingSlash(process.env.CONFIG_PUBLIC_URL),
  panel: {
    password: process.env.CONFIG_PANEL_PASSWORD || '',
    secret: process.env.CONFIG_SESSION_SECRET || process.env.CONFIG_PANEL_PASSWORD || ''
  },
  storage: {
    // v$ync Data API: a base pode vir com ou sem o sufixo /api.
    apiUrl: storageApiUrl(),
    // Token `vs_live_...` criado em POST /api/account/tokens (o valor aparece uma vez só).
    token: (process.env.CONFIG_STORAGE_TOKEN || process.env.VSYNC_API_TOKEN || '').trim(),
    // Toda a persistência do bot vive nesta pasta remota (o disco do Render é efêmero).
    root: trimTrailingSlash(process.env.CONFIG_STORAGE_ROOT || '/wabot'),
    timeoutMs: Number(process.env.CONFIG_STORAGE_TIMEOUT_MS || 15000)
  },
  cupula: {
    baseUrl: trimTrailingSlash(process.env.CONFIG_CUPULA_URL || 'https://cupula.online'),
    autoStartMin: Math.min(30, Math.max(1, Number(process.env.CONFIG_CUPULA_AUTOSTART || 5)))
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
  if (!config.storage.token) missing.push('CONFIG_STORAGE_TOKEN');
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
