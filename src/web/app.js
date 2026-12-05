import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import QRCode from 'qrcode';
import config from '../config.js';
import logger from '../logger.js';
import { getStatus, notePing, recentMessages } from '../runtime.js';
import { readSettings, updateSettings } from '../settings.js';
import storage, { storageStatus, ROOT as STORAGE_ROOT } from '../storage.js';
import {
  requirePanelAuth,
  passwordMatches,
  issueSessionCookie,
  clearSessionCookie,
  isSecureRequest,
  hasSession
} from './auth.js';
import { loginPage, panelPage } from './views.js';
import { startConnection, restartConnection, restartForQr, requestPairingCode, logout, authStats, getSocket } from '../connection.js';
import { buildOwners, listGroups, invalidateGroupsCache, buildDiagnostics } from './overview.js';
import { reloadRegistry } from '../commands.js';
import { IMAGE_KINDS, MAX_IMAGE_BYTES, imageStatuses, removeImage, saveImage } from '../utils/images.js';

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 10;
const loginAttempts = new Map();

function loginBlocked(ip) {
  const entry = loginAttempts.get(ip);
  if (!entry) return false;
  if (Date.now() - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.delete(ip);
    return false;
  }
  return entry.count >= LOGIN_MAX_ATTEMPTS;
}

function registerFailure(ip) {
  const entry = loginAttempts.get(ip);
  if (!entry || Date.now() - entry.firstAt > LOGIN_WINDOW_MS) {
    loginAttempts.set(ip, { count: 1, firstAt: Date.now() });
    return;
  }
  entry.count += 1;
}

async function qrDataUrl(status) {
  if (status.connection !== 'qr' || !status.qr) return null;
  try {
    return await QRCode.toDataURL(status.qr, { margin: 1, width: 512, errorCorrectionLevel: 'M' });
  } catch {
    return null;
  }
}

export function createApp({ ensureStarted = async () => {} } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));
  app.use(express.urlencoded({ extended: false }));
  app.use('/static', express.static(publicDir, { index: false }));

  const auth = requirePanelAuth(config.panel.secret);

  // Endpoints públicos expõem o mínimo: o QR e o número ficam só no /painel.
  app.get('/', (_request, response) => {
    response.json({ service: 'wabot', panel: '/painel' });
  });

  // Endpoint de keep-alive: o cron externo bate aqui para o Render não dormir.
  // Responde na hora: um boot frio (API de arquivos hibernando) não pode
  // segurar o ping do cron até o timeout dele.
  app.get('/on', (_request, response) => {
    notePing();
    ensureStarted().catch(error => logger.error(`Falha ao iniciar serviços: ${error.message}`));
    response.json({ ok: true, service: 'online' });
  });

  app.get('/health', (_request, response) => {
    response.json({ ok: true });
  });

  const loginBotName = async () => (await readSettings().catch(() => null))?.botName || 'WaBot';

  app.get('/painel/login', async (request, response) => {
    if (hasSession(request, config.panel.secret)) {
      response.redirect('/painel');
      return;
    }
    response.type('html').send(loginPage({ publicUrl: config.publicUrl, botName: await loginBotName() }));
  });

  app.post('/painel/login', async (request, response) => {
    const ip = request.ip || 'desconhecido';
    if (loginBlocked(ip)) {
      response.status(429).type('html').send(loginPage({
        error: 'Muitas tentativas. Tente novamente em alguns minutos.',
        botName: await loginBotName()
      }));
      return;
    }

    const password = request.body?.password;
    if (!passwordMatches(config.panel.password, password)) {
      registerFailure(ip);
      logger.warn(`Tentativa de login inválida no painel (${ip})`);
      response.status(401).type('html').send(loginPage({ error: 'Senha incorreta.', botName: await loginBotName() }));
      return;
    }

    loginAttempts.delete(ip);
    issueSessionCookie(response, config.panel.secret, { secure: isSecureRequest(request) });
    logger.info(`Login no painel efetuado (${ip})`);
    response.redirect('/painel');
  });

  app.post('/painel/logout', (request, response) => {
    clearSessionCookie(response);
    response.redirect('/painel/login');
  });

  app.get('/painel', auth, async (_request, response) => {
    const settings = await readSettings().catch(() => ({ botName: 'WaBot' }));
    response.type('html').send(panelPage({ botName: settings.botName }));
  });

  app.get('/api/status', auth, async (_request, response) => {
    const status = getStatus();
    const settings = await readSettings().catch(() => null);
    let images = null;
    let imageError = null;
    try {
      images = await imageStatuses();
    } catch (error) {
      imageError = error.message;
    }
    const session = await authStats();
    if (session) status.auth = { ...status.auth, ...session };
    response.json({
      ok: true,
      status,
      settings,
      images,
      imageError,
      storage: {
        root: STORAGE_ROOT,
        ok: !storageStatus.lastError,
        lastError: storageStatus.lastError,
        lastFolderError: storageStatus.lastFolderError,
        urlForm: storageStatus.urlForm ?? null,
        layout: storageStatus.layout,
        maxBytes: storageStatus.maxBytes,
        limitError: storageStatus.limitError,
        verifyError: storageStatus.verifyError,
        lastFlushAt: storageStatus.lastWriteAt || null,
        writes: storageStatus.writes
      },
      qrDataUrl: await qrDataUrl(status)
    });
  });

  // Uma chamada só para o painel: status, donos, grupos e diagnóstico.
  app.get('/api/messages', auth, (request, response) => {
    const status = getStatus();
    response.json({
      ok: true,
      me: status.me,
      connection: status.connection,
      messages: recentMessages(request.query.limit)
    });
  });

  app.get('/api/overview', auth, async (request, response) => {
    const status = getStatus();
    const settings = await readSettings().catch(() => null);
    const session = await authStats();
    if (session) status.auth = { ...status.auth, ...session };

    let images = null;
    let imageError = null;
    try {
      images = await imageStatuses();
    } catch (error) {
      imageError = error.message;
    }

    const groups = await listGroups({ force: request.query.groups === '1' }).catch(error => ({
      available: false, list: [], error: error.message, cached: false
    }));

    response.json({
      ok: true,
      status,
      settings,
      images,
      imageError,
      owners: buildOwners(settings),
      groups,
      diagnostics: await buildDiagnostics().catch(error => ({ error: error.message })),
      storage: {
        root: STORAGE_ROOT,
        ok: !storageStatus.lastError,
        lastError: storageStatus.lastError,
        lastFolderError: storageStatus.lastFolderError,
        urlForm: storageStatus.urlForm ?? null,
        layout: storageStatus.layout,
        maxBytes: storageStatus.maxBytes,
        limitError: storageStatus.limitError,
        verifyError: storageStatus.verifyError,
        lastFlushAt: storageStatus.lastWriteAt || null,
        writes: storageStatus.writes
      },
      qrDataUrl: await qrDataUrl(status)
    });
  });

  app.post('/api/tools/restart', auth, async (_request, response) => {
    try {
      await restartConnection();
      response.json({ ok: true });
    } catch (error) {
      response.status(400).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/tools/reload', auth, async (_request, response) => {
    try {
      const registry = await reloadRegistry();
      response.json({
        ok: true,
        commands: registry.list.length,
        errors: registry.errors.map(item => `${item.file}: ${item.message}`)
      });
    } catch (error) {
      response.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/tools/groups/refresh', auth, async (_request, response) => {
    invalidateGroupsCache();
    const groups = await listGroups({ force: true });
    response.json({ ok: groups.available, groups, error: groups.error });
  });

  app.post('/api/tools/groups/leave', auth, async (request, response) => {
    const jid = String(request.body?.jid || '').trim();
    if (!jid.endsWith('@g.us')) {
      response.status(400).json({ ok: false, error: 'Grupo inválido.' });
      return;
    }
    const socket = getSocket();
    if (!socket?.groupLeave) {
      response.status(400).json({ ok: false, error: 'O bot não está conectado.' });
      return;
    }
    try {
      await socket.groupLeave(jid);
      invalidateGroupsCache();
      logger.warn(`Painel: o bot saiu do grupo ${jid}`);
      response.json({ ok: true });
    } catch (error) {
      response.status(400).json({ ok: false, error: error.message });
    }
  });

  app.get('/api/logs', auth, (request, response) => {
    const since = Number(request.query.since) || 0;
    const lines = logger.history(500).filter(line => line.seq > since);
    response.json({ ok: true, lines });
  });

  app.post('/api/settings', auth, async (request, response) => {
    const body = request.body || {};
    const prefix = String(body.prefix || '').trim();
    if (prefix && prefix.length > 3) {
      response.status(400).json({ ok: false, error: 'O prefixo deve ter no máximo 3 caracteres.' });
      return;
    }
    const ownerName = String(body.ownerName || '').trim();
    if (ownerName.length > 40) {
      response.status(400).json({ ok: false, error: 'O nome do dono deve ter no máximo 40 caracteres.' });
      return;
    }

    const settings = await updateSettings(current => {
      current.botName = String(body.botName || current.botName).trim() || current.botName;
      current.ownerName = ownerName || current.ownerName;
      current.prefix = prefix || current.prefix;
      if (Array.isArray(body.ownerNumbers)) current.ownerNumbers = body.ownerNumbers;
      if (typeof body.botEnabled === 'boolean') current.botEnabled = body.botEnabled;
      if (typeof body.selfMode === 'boolean') current.selfMode = body.selfMode;
      if (typeof body.readMessages === 'boolean') current.readMessages = body.readMessages;
    });

    response.json({ ok: true, settings });
  });

  const imageBody = express.raw({
    type: ['image/jpeg', 'image/png', 'image/webp'],
    limit: MAX_IMAGE_BYTES
  });

  app.post('/api/settings/images/:kind', auth, imageBody, async (request, response) => {
    const { kind } = request.params;
    if (!IMAGE_KINDS.includes(kind)) {
      response.status(400).json({ ok: false, error: 'Tipo de imagem inválido.' });
      return;
    }
    if (!Buffer.isBuffer(request.body)) {
      response.status(400).json({ ok: false, error: 'Envie uma imagem JPEG, PNG ou WebP.' });
      return;
    }

    const image = await saveImage(kind, request.body, request.headers['content-type']);
    response.json({ ok: true, image });
  });

  app.delete('/api/settings/images/:kind', auth, async (request, response) => {
    const { kind } = request.params;
    if (!IMAGE_KINDS.includes(kind)) {
      response.status(400).json({ ok: false, error: 'Tipo de imagem inválido.' });
      return;
    }
    await removeImage(kind);
    response.json({ ok: true, images: await imageStatuses() });
  });

  // Diagnóstico: grava, lê de volta e apaga um arquivo, mostrando cada passo.
  app.post('/api/storage/test', auth, async (_request, response) => {
    const steps = [];
    const file = `diagnostics/teste-${Date.now()}.json`;
    const payload = JSON.stringify({ ok: true, at: new Date().toISOString() });

    const step = async (name, fn) => {
      const started = Date.now();
      try {
        const detail = await fn();
        steps.push({ name, ok: true, ms: Date.now() - started, detail: detail ?? null });
        return true;
      } catch (error) {
        steps.push({ name, ok: false, ms: Date.now() - started, detail: error.message });
        return false;
      }
    };

    const updated = JSON.stringify({ ok: true, at: new Date().toISOString(), editado: true });

    await step('gravar', () => storage.writeFile(file, payload));
    let readBack = null;
    const readOk = await step('ler de volta', async () => {
      readBack = await storage.readFile(file);
      return 'conteúdo recebido';
    });
    if (readOk) {
      steps.push({
        name: 'conteúdo confere',
        ok: readBack === payload,
        ms: 0,
        detail: readBack === payload ? 'igual ao gravado' : `recebido: ${String(readBack).slice(0, 160)}`
      });
    }

    // A atualização é o caso que quebrava: criar funcionava, atualizar não.
    const updateOk = await step('atualizar', () => storage.writeFile(file, updated));
    if (updateOk) {
      let again = null;
      const rereadOk = await step('ler o atualizado', async () => {
        again = await storage.readFile(file);
        return 'conteúdo recebido';
      });
      if (rereadOk) {
        steps.push({
          name: 'atualização confere',
          ok: again === updated,
          ms: 0,
          detail: again === updated ? 'igual ao gravado' : `recebido: ${String(again).slice(0, 160)}`
        });
      }
    }

    await step('apagar', () => storage.deleteFile(file));

    await step('medir limite', () => storage.detectLimit());

    response.json({
      ok: steps.every(item => item.ok),
      root: STORAGE_ROOT,
      urlForm: storageStatus.urlForm ?? null,
      maxBytes: storageStatus.maxBytes ?? null,
      limitError: storageStatus.limitError ?? null,
      verifyError: storageStatus.verifyError ?? null,
      steps
    });
  });

  app.post('/api/connect/pairing', auth, async (request, response) => {
    const number = String(request.body?.number || '').replace(/\D/g, '');
    if (number.length < 10) {
      response.status(400).json({ ok: false, error: 'Informe DDI + DDD + número (ex: 5511999999999).' });
      return;
    }
    try {
      const code = await requestPairingCode(number);
      response.json({ ok: true, code });
    } catch (error) {
      response.status(400).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/connect/qr', auth, async (_request, response) => {
    try {
      const status = getStatus();
      if (status.connection === 'open') {
        response.status(400).json({ ok: false, error: 'O bot já está conectado. Desconecte antes de gerar um novo QR.' });
        return;
      }
      await restartForQr();
      response.json({ ok: true });
    } catch (error) {
      response.status(500).json({ ok: false, error: error.message });
    }
  });

  app.post('/api/disconnect', auth, async (_request, response) => {
    try {
      await logout();
      response.json({ ok: true });
    } catch (error) {
      response.status(500).json({ ok: false, error: error.message });
    }
  });

  app.use((error, _request, response, _next) => {
    logger.error(`Erro no painel: ${error.message}`);
    const status = error.status === 413 ? 413 : Number(error.statusCode) || 500;
    response.status(status).json({
      ok: false,
      error: status >= 500 ? 'erro interno' : error.message
    });
  });

  return app;
}

export default createApp;
