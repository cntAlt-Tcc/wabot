(() => {
  const $ = id => document.getElementById(id);
  const IMAGE_KINDS = ['menu', 'menumemb', 'menuadm', 'menudono', 'menusalas', 'welcome', 'leave'];

  const THEME_KEY = 'wabot-theme';

  function storedTheme() {
    try {
      return localStorage.getItem(THEME_KEY);
    } catch (error) {
      return null;
    }
  }

  function saveTheme(theme) {
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch (error) {}
  }

  function applyTheme(theme) {
    const dark = theme === 'dark';
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const button = $('theme-toggle');
    if (button) {
      button.dataset.theme = dark ? 'dark' : 'light';
      if (button.setAttribute) button.setAttribute('aria-pressed', String(dark));
      if (button.setAttribute) button.setAttribute('title', dark ? 'Mudar para tema claro' : 'Mudar para tema escuro');
    }
    const icon = $('theme-icon');
    if (icon) icon.textContent = dark ? '☀' : '☾';
    const label = $('theme-label');
    if (label) label.textContent = dark ? 'Tema claro' : 'Tema escuro';
    const meta = $('theme-color');
    if (meta && meta.setAttribute) meta.setAttribute('content', dark ? '#0b0b0d' : '#e8e8ea');
  }

  function initTheme() {
    // O <head> já aplicou o tema antes da pintura; aqui só sincronizamos o botão.
    const initial = document.documentElement.dataset.theme || storedTheme() || 'light';
    applyTheme(initial === 'dark' ? 'dark' : 'light');
    const button = $('theme-toggle');
    if (!button) return;
    button.addEventListener('click', () => {
      const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      saveTheme(next);
      applyTheme(next);
    });
  }

  const state = {
    lastLogSeq: 0,
    settingsLoaded: false,
    busy: false,
    settings: null,
    owners: [],
    groups: [],
    query: ''
  };

  function escapeHtml(value) {
    return String(value ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatDuration(seconds) {
    const total = Math.max(0, Math.floor(seconds || 0));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const secs = total % 60;
    const parts = [];
    if (days) parts.push(`${days}d`);
    if (hours) parts.push(`${hours}h`);
    if (minutes) parts.push(`${minutes}m`);
    if (!days && !hours) parts.push(`${secs}s`);
    return parts.join(' ') || '0s';
  }

  function ago(timestamp) {
    if (!timestamp) return 'nunca';
    return `${formatDuration(Math.max(0, (Date.now() - timestamp) / 1000))} atrás`;
  }

  let toastTimer;
  function notify(message) {
    const toast = $('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function setFeedback(id, message, kind) {
    const element = $(id);
    if (!element) return;
    element.textContent = message || '';
    element.className = `feedback ${kind || ''}`;
  }

  async function api(path, options = {}) {
    const response = await fetch(path, {
      headers: { 'content-type': 'application/json' },
      ...options
    });
    if (response.status === 401) {
      window.location.href = '/painel/login';
      throw new Error('sessão expirada');
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) throw new Error(data.error || `falha (${response.status})`);
    return data;
  }

  function withBusy(button, fn) {
    return async () => {
      if (state.busy) return;
      state.busy = true;
      if (button) button.disabled = true;
      try {
        await fn();
      } catch (error) {
        notify(error.message);
      } finally {
        state.busy = false;
        if (button) button.disabled = false;
      }
    };
  }

  function renderChart(hourly = []) {
    const bars = $('chart-bars');
    if (!bars) return;
    const max = Math.max(1, ...hourly.map(item => item.total));
    const peak = hourly.reduce((best, item) => (item.total > (best?.total || 0) ? item : best), null);
    bars.innerHTML = hourly
      .map(item => {
        const height = Math.round((item.total / max) * 100);
        const highlight = peak && item.label === peak.label && peak.total > 0 ? ' highlight' : '';
        return `<div class="bar-col"><div class="bar${highlight}" style="height:${Math.max(2, height)}%" title="${item.label}: ${item.total}"></div><span class="month">${item.label}</span></div>`;
      })
      .join('');
    const total = hourly.reduce((sum, item) => sum + item.total, 0);
    $('chart-total').textContent = `${total} nas últimas ${hourly.length}h`;
    const axis = $('chart-yaxis');
    if (axis) {
      const middle = max > 2 ? Math.round(max / 2) : '';
      axis.innerHTML = `<span>${max}</span><span>${middle}</span><span>0</span>`;
    }
  }

  const KIND_LABEL = { imagem: 'imagem', vídeo: 'vídeo', áudio: 'áudio', figurinha: 'figurinha', documento: 'documento' };
  const KIND_ICON = { imagem: '▤', vídeo: '▶', áudio: '♪', figurinha: '◆', documento: '▦' };
  const TICK = '<svg class="wa-tick" viewBox="0 0 16 11" aria-hidden="true"><path d="M11.3.7 5 7l-2.3-2.3-1.1 1.1L5 9.2 12.4 1.8z"/><path d="M15.6 1.1 9.3 7.4 8.2 6.3 7.1 7.4l2.2 2.2 7.4-7.4z"/></svg>';

  function chatLabel(jid, isGroup) {
    if (!jid) return '';
    const number = String(jid).replace(/@.*$/, '');
    return isGroup ? `Grupo ${number}` : `+${number}`;
  }

  function chatTime(at) {
    const date = new Date(at || Date.now());
    return date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  }

  function renderChat(payload = {}) {
    const body = $('chat-body');
    if (!body) return;
    const messages = Array.isArray(payload.messages) ? payload.messages : [];
    const me = payload.me || state.status?.me || null;

    const title = $('chat-title');
    if (title) title.textContent = me?.name || (me?.number ? `+${me.number}` : (state.settings?.botName || 'WaBot'));
    const sub = $('chat-sub');
    if (sub) {
      const who = me?.number ? `+${me.number}` : 'aguardando conexão';
      sub.textContent = messages.length
        ? `${who} · ${messages.length} de 10 últimas mensagens`
        : `${who} · aguardando mensagens`;
    }
    const count = $('chat-count');
    if (count) count.textContent = String(messages.length);
    const updated = $('chat-updated');
    if (updated) updated.textContent = messages.length ? 'últimas 10 lidas' : 'sem mensagens';

    if (!messages.length) {
      body.innerHTML = '<p class="wa-empty">Nada por aqui ainda. Assim que o bot receber uma mensagem, ela aparece nesta tela.</p>';
      return;
    }

    let previous = null;
    const bubbles = messages.map(item => {
      const mine = Boolean(item.fromMe);
      const chat = item.chatName || chatLabel(item.chatJid, item.isGroup);
      const author = mine ? 'Você' : (item.fromName || '');
      // Em conversa individual o nome do chat e do autor são o mesmo.
      const meta = author && author !== chat ? [chat, author].filter(Boolean).join(' · ') : chat;
      const sameAuthor = previous && previous.meta === meta && previous.mine === mine;
      previous = { meta, mine };
      const kind = item.kind && KIND_LABEL[item.kind]
        ? `<span class="wa-kind">${KIND_ICON[item.kind]} ${KIND_LABEL[item.kind]}</span>`
        : '';
      const text = item.text ? `<p class="wa-text">${escapeHtml(item.text)}</p>` : '';
      return `<div class="wa-row ${mine ? 'out' : 'in'}${sameAuthor ? ' cont' : ''}">
        <div class="wa-bubble">
          ${meta && !sameAuthor ? `<span class="wa-name">${escapeHtml(meta)}</span>` : ''}
          ${kind}
          ${text}
          <span class="wa-time">${chatTime(item.at)}${mine ? TICK : ''}</span>
        </div>
      </div>`;
    });
    body.innerHTML = `<div class="wa-day">Hoje</div>${bubbles.join('')}`;
    body.scrollTop = body.scrollHeight;
  }

  async function refreshMessages() {
    try {
      renderChat(await api('/api/messages'));
    } catch (error) {
      if (error.message === 'sessão expirada') return;
      renderChat({ messages: [] });
    }
  }

  function renderOwners(owners = []) {
    state.owners = owners;
    const body = $('owners-body');
    if (!body) return;
    const term = state.query;
    const visible = owners.filter(owner => !term || owner.number.includes(term) || owner.label.toLowerCase().includes(term));
    body.innerHTML = visible.length
      ? visible.map(owner => `<tr>
          <td>${escapeHtml(owner.display)}</td>
          <td>${escapeHtml(owner.label)}${owner.principal ? ' <span class="status ok">principal</span>' : ''}</td>
          <td><button class="ghost tiny" data-owner="${escapeHtml(owner.number)}" type="button">remover</button></td>
        </tr>`).join('')
      : '<tr><td colspan="3" class="empty">Nenhum dono configurado.</td></tr>';
    $('owners-count').textContent = owners.length ? `(${owners.length})` : '(0)';
    bindOwnerButtons();
  }

  function bindOwnerButtons() {
    const body = $('owners-body');
    const buttons = body?.querySelectorAll ? body.querySelectorAll('button[data-owner]') : [];
    for (const button of buttons) {
      button.addEventListener('click', withBusy(button, async () => {
        const number = button.dataset.owner;
        const owners = (state.settings?.ownerNumbers || []).filter(item => String(item) !== number);
        await saveSettings({ ownerNumbers: owners });
        setFeedback('owners-feedback', 'Dono removido.', 'ok');
        notify('Dono removido');
      }));
    }
  }

  function renderGroups(groups) {
    state.groups = groups?.list || [];
    const body = $('groups-body');
    if (!body) return;
    const term = state.query;
    const visible = state.groups.filter(group => !term || group.name.toLowerCase().includes(term));
    if (!visible.length) {
      const message = groups?.available === false
        ? `Não foi possível listar: ${escapeHtml(groups.error || 'bot desconectado')}`
        : 'O bot não está em nenhum grupo.';
      body.innerHTML = `<tr><td colspan="6" class="empty">${message}</td></tr>`;
    } else {
      body.innerHTML = visible.map(group => `<tr>
        <td>${escapeHtml(group.name)}</td>
        <td>${group.participants}</td>
        <td>${group.admins}</td>
        <td><span class="status ${group.botIsAdmin ? 'ok' : 'warn'}">${group.botIsAdmin ? 'admin' : 'membro'}</span></td>
        <td>${group.ageSeconds ? formatDuration(group.ageSeconds) : '-'}</td>
        <td><button class="ghost tiny" data-group="${escapeHtml(group.jid)}" type="button">sair</button></td>
      </tr>`).join('');
      bindGroupButtons();
    }
    $('groups-count').textContent = state.groups.length ? `(${state.groups.length})` : '(0)';
    $('kpi-groups').textContent = String(state.groups.length);
  }

  function bindGroupButtons() {
    const body = $('groups-body');
    const buttons = body?.querySelectorAll ? body.querySelectorAll('button[data-group]') : [];
    for (const button of buttons) {
      button.addEventListener('click', withBusy(button, async () => {
        const jid = button.dataset.group;
        if (!window.confirm('O bot vai sair deste grupo. Continuar?')) return;
        await api('/api/tools/groups/leave', { method: 'POST', body: JSON.stringify({ jid }) });
        setFeedback('groups-feedback', 'O bot saiu do grupo.', 'ok');
        notify('Saiu do grupo');
        await refreshOverview({ groups: true });
      }));
    }
  }

  function applyDiagnostics(diagnostics) {
    if (!diagnostics || diagnostics.error) {
      $('diag-node').textContent = 'indisponível';
      return;
    }
    $('diag-node').textContent = `${diagnostics.node} · ${diagnostics.platform}`;
    const ffmpeg = diagnostics.ffmpeg || {};
    $('diag-ffmpeg').textContent = ffmpeg.ok ? 'ok' : 'não encontrado';
    $('diag-commands').textContent = diagnostics.commands?.total === null
      ? '-'
      : `${diagnostics.commands.total}${diagnostics.commands.errors ? ` (${diagnostics.commands.errors} com erro)` : ''}`;
    $('diag-instance').textContent = `${diagnostics.instance?.owner ? 'dona' : 'espera'} · ${String(diagnostics.instance?.id || '-').slice(-8)}`;
    $('diag-memory').textContent = `${diagnostics.rssMb} MB rss / ${diagnostics.heapUsedMb} MB heap`;
    const storage = diagnostics.storage || {};
    $('diag-storage').textContent = storage.lastError
      ? `erro: ${storage.lastError}`
      : `${storage.urlForm || 'ok'}${storage.maxBytes ? ` · ~${storage.maxBytes}B` : ''}`;
  }

  // Um id ausente no HTML não pode interromper o resto da atualização.
  function applyStatus(data) {
    try {
      applyStatusFields(data);
    } catch (error) {
      console.error('painel: falha ao aplicar o status', error);
    }
  }

  function applyStatusFields(data) {
    const status = data.status;
    const badge = $('conn-badge');
    badge.textContent = status.connection;
    badge.className = `badge badge-${status.connection}`;
    $('promo-connection').textContent = status.connection;
    $('promo-number').textContent = status.me?.number ? `+${status.me.number}` : 'sem número';

    $('s-connection').textContent = status.connection;
    $('s-number').textContent = status.me?.number || '-';
    $('s-name').textContent = status.me?.name || '-';
    $('s-uptime').textContent = formatDuration(status.uptimeSeconds);
    $('kpi-uptime').textContent = formatDuration(status.uptimeSeconds);
    $('s-memory').textContent = `${status.memoryMb} MB`;
    $('s-messages').textContent = `${status.counters.messagesReceived} ↓ / ${status.counters.messagesSent} ↑`;
    $('kpi-messages').textContent = String(status.counters.messagesReceived + status.counters.messagesSent);
    $('kpi-commands').textContent = String(status.counters.commandsRun);
    $('s-reconnects').textContent = String(status.counters.reconnects);
    $('s-auth').textContent = status.auth.registered ? 'registrada' : 'sem sessão';
    const saved = status.auth;
    $('s-auth-saved').textContent = saved.savedAt
      ? `${saved.savedRegistered ? 'sim' : 'não'}${saved.savedNumber ? ` (${saved.savedNumber})` : ''}`
      : '-';
    $('s-keepalive').textContent = status.keepAlive.lastPingAt ? ago(status.keepAlive.lastPingAt) : 'nunca';
    $('filters-updated').textContent = `atualizado ${new Date().toLocaleTimeString('pt-BR')}`;

    const stability = Math.max(0, 100 - status.counters.reconnects * 10);
    const ring = $('health-ring');
    if (ring) ring.style.background = `conic-gradient(#777 0 ${stability}%,#e7e7e7 ${stability}% 100%)`;
    $('health-value').textContent = `${stability}%`;
    $('health-caption').textContent = status.counters.reconnects
      ? `${status.counters.reconnects} reconexão(ões)`
      : 'sem quedas';

    renderChart(status.hourly || []);

    const qrWrap = $('qr-wrap');
    if (data.qrDataUrl) {
      $('qr-image').src = data.qrDataUrl;
      $('qr-updated').textContent = `QR gerado ${ago(status.qrUpdatedAt)}`;
      qrWrap.classList.remove('hidden');
      $('connect-hint').textContent = 'Abra o WhatsApp → Dispositivos conectados → Conectar dispositivo e escaneie o QR.';
    } else {
      qrWrap.classList.add('hidden');
      if (status.connection === 'open') {
        $('connect-hint').textContent = `Conectado como ${status.me?.name || status.me?.number || 'bot'}. Use "Desconectar" para trocar de número.`;
      } else if (status.connection === 'logged_out') {
        $('connect-hint').textContent = 'Sessão encerrada. Gere um novo QR ou um código de pareamento.';
      } else {
        $('connect-hint').textContent = 'Aguardando conexão. Se o QR não aparecer, clique em "QR".';
      }
    }

    const codeBox = $('pair-code');
    if (status.pairingCode) {
      codeBox.innerHTML = `${escapeHtml(status.pairingCode)}<small>WhatsApp → Dispositivos conectados → Conectar com número de telefone</small>`;
      codeBox.classList.remove('hidden');
    } else {
      codeBox.classList.add('hidden');
    }

    if (!state.settingsLoaded && data.settings) {
      const settings = data.settings;
      state.settings = settings;
      $('f-botName').value = settings.botName || '';
      $('f-ownerName').value = settings.ownerName || '';
      $('f-prefix').value = settings.prefix || '';
      $('f-ownerNumbers').value = (settings.ownerNumbers || []).join(', ');
      $('f-botEnabled').checked = settings.botEnabled !== false;
      $('f-selfMode').checked = Boolean(settings.selfMode);
      $('f-readMessages').checked = Boolean(settings.readMessages);
      const brand = $('bot-name');
      if (brand) brand.textContent = settings.botName || 'WaBot';
      state.settingsLoaded = true;
    }

    if (data.images) {
      for (const kind of IMAGE_KINDS) {
        const element = $(`image-${kind}-status`);
        const clear = $(`image-${kind}-clear`);
        if (!element) continue;
        element.textContent = data.images[kind] ? 'Imagem configurada' : 'Sem imagem configurada';
        if (clear) clear.disabled = !data.images[kind];
      }
    } else if (data.imageError) {
      for (const kind of IMAGE_KINDS) {
        const element = $(`image-${kind}-status`);
        if (element) element.textContent = 'Não foi possível consultar';
      }
      setFeedback('images-feedback', `Falha ao consultar imagens: ${data.imageError}`, 'error');
    }

    if (data.storage) {
      $('st-root').textContent = data.storage.root;
      const problems = [data.storage.lastError, data.storage.lastFolderError].filter(Boolean);
      $('st-status').textContent = problems.length ? `erro: ${problems[0]}` : data.storage.ok ? 'ok' : 'verificando';
      $('st-last').textContent = data.storage.lastFlushAt ? ago(data.storage.lastFlushAt) : 'nenhuma ainda';
      const form = data.storage.urlForm || 'detectando';
      const layout = data.storage.layout === 'plano' ? 'layout plano' : 'pastas';
      const limit = data.storage.maxBytes ? ` · ~${data.storage.maxBytes}B/arquivo` : '';
      $('st-form').textContent = `${form} · ${layout}${limit}`;
    }

    renderOwners(data.owners || []);
    renderGroups(data.groups);
    applyDiagnostics(data.diagnostics);
  }

  function appendLogs(lines) {
    const box = $('logs');
    if (!lines.length) return;
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
    for (const line of lines) {
      const element = document.createElement('span');
      element.className = `log-${line.level}`;
      element.textContent = `${new Date(line.at).toLocaleTimeString('pt-BR')} [${line.level}] ${line.message}\n`;
      box.appendChild(element);
      state.lastLogSeq = Math.max(state.lastLogSeq, line.seq || 0);
    }
    while (box.childElementCount > 400) box.removeChild(box.firstChild);
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  async function refreshOverview({ groups = false } = {}) {
    try {
      const data = await api(`/api/overview${groups ? '?groups=1' : ''}`);
      applyStatus(data);
    } catch (error) {
      console.warn('overview:', error.message);
    }
  }

  let logsInFlight = false;
  async function refreshLogs() {
    if (logsInFlight) return;
    logsInFlight = true;
    try {
      const data = await api(`/api/logs?since=${state.lastLogSeq}`);
      appendLogs(data.lines || []);
    } catch (error) {
      console.warn('logs:', error.message);
    } finally {
      logsInFlight = false;
    }
  }

  function settingsPayload(overrides = {}) {
    return {
      botName: $('f-botName').value.trim(),
      ownerName: $('f-ownerName').value.trim(),
      prefix: $('f-prefix').value.trim(),
      ownerNumbers: $('f-ownerNumbers').value.split(',').map(value => value.replace(/\D/g, '')).filter(Boolean),
      botEnabled: $('f-botEnabled').checked,
      selfMode: $('f-selfMode').checked,
      readMessages: $('f-readMessages').checked,
      ...overrides
    };
  }

  async function saveSettings(overrides = {}) {
    const data = await api('/api/settings', { method: 'POST', body: JSON.stringify(settingsPayload(overrides)) });
    state.settings = data.settings;
    $('f-ownerNumbers').value = (data.settings.ownerNumbers || []).join(', ');
    await refreshOverview();
    return data;
  }

  $('pair-btn').addEventListener('click', withBusy($('pair-btn'), async () => {
    const number = $('pair-number').value.replace(/\D/g, '');
    if (number.length < 10) {
      setFeedback('connect-feedback', 'Informe DDI + DDD + número (ex: 5511999999999).', 'error');
      return;
    }
    setFeedback('connect-feedback', 'Gerando código de pareamento...');
    const data = await api('/api/connect/pairing', { method: 'POST', body: JSON.stringify({ number }) });
    setFeedback('connect-feedback', `Código gerado: ${data.code}`, 'ok');
    await refreshOverview();
  }));

  $('qr-btn').addEventListener('click', withBusy($('qr-btn'), async () => {
    setFeedback('connect-feedback', 'Gerando novo QR Code...');
    await api('/api/connect/qr', { method: 'POST' });
    setFeedback('connect-feedback', 'QR Code solicitado. Aguarde alguns segundos.', 'ok');
    await refreshOverview();
  }));

  $('disconnect-btn').addEventListener('click', withBusy($('disconnect-btn'), async () => {
    if (!window.confirm('Desconectar o WhatsApp e apagar a sessão salva?')) return;
    await api('/api/disconnect', { method: 'POST' });
    setFeedback('connect-feedback', 'Bot desconectado. Gere um novo QR para conectar outro número.', 'ok');
    await refreshOverview();
  }));

  $('settings-form').addEventListener('submit', async event => {
    event.preventDefault();
    setFeedback('settings-feedback', 'Salvando...');
    try {
      const data = await saveSettings();
      const brand = $('bot-name');
      if (brand) brand.textContent = data.settings.botName;
      setFeedback('settings-feedback', 'Configurações salvas.', 'ok');
      notify('Configurações salvas');
    } catch (error) {
      setFeedback('settings-feedback', `Erro: ${error.message}`, 'error');
    }
  });

  $('owner-add-form').addEventListener('submit', async event => {
    event.preventDefault();
    const number = $('owner-number-input').value.replace(/\D/g, '');
    if (number.length < 10) {
      setFeedback('owners-feedback', 'Número inválido. Use DDI + DDD + número.', 'error');
      return;
    }
    try {
      const owners = [...new Set([...(state.settings?.ownerNumbers || []).map(String), number])];
      await saveSettings({ ownerNumbers: owners });
      $('owner-number-input').value = '';
      setFeedback('owners-feedback', 'Dono adicionado.', 'ok');
      notify('Dono adicionado');
    } catch (error) {
      setFeedback('owners-feedback', `Erro: ${error.message}`, 'error');
    }
  });

  $('owners-refresh').addEventListener('click', withBusy($('owners-refresh'), () => refreshOverview()));
  $('refresh').addEventListener('click', withBusy($('refresh'), () => refreshOverview({ groups: true })));
  $('promo-refresh').addEventListener('click', withBusy($('promo-refresh'), () => refreshOverview({ groups: true })));
  $('groups-refresh').addEventListener('click', withBusy($('groups-refresh'), async () => {
    const data = await api('/api/tools/groups/refresh', { method: 'POST' });
    renderGroups(data.groups);
    setFeedback('groups-feedback', data.ok ? 'Grupos atualizados.' : `Falha: ${data.error || 'desconhecido'}`, data.ok ? 'ok' : 'error');
  }));

  for (const kind of IMAGE_KINDS) {
    const upload = $(`image-${kind}-upload`);
    const clear = $(`image-${kind}-clear`);
    const input = $(`image-${kind}-file`);

    upload.addEventListener('click', withBusy(upload, async () => {
      const file = input.files?.[0];
      if (!file) {
        setFeedback('images-feedback', 'Selecione uma imagem antes de enviar.', 'error');
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        setFeedback('images-feedback', 'A imagem deve ter no máximo 2 MB.', 'error');
        return;
      }
      setFeedback('images-feedback', 'Enviando imagem...');
      await api(`/api/settings/images/${kind}`, {
        method: 'POST',
        headers: { 'content-type': file.type },
        body: file
      });
      input.value = '';
      setFeedback('images-feedback', 'Imagem salva no armazenamento remoto.', 'ok');
      await refreshOverview();
    }));

    clear.addEventListener('click', withBusy(clear, async () => {
      setFeedback('images-feedback', 'Removendo imagem...');
      await api(`/api/settings/images/${kind}`, { method: 'DELETE' });
      setFeedback('images-feedback', 'Imagem removida.', 'ok');
      await refreshOverview();
    }));
  }

  $('tool-restart').addEventListener('click', withBusy($('tool-restart'), async () => {
    setFeedback('tools-feedback', 'Reiniciando a conexão...');
    await api('/api/tools/restart', { method: 'POST' });
    setFeedback('tools-feedback', 'Conexão reiniciada.', 'ok');
    notify('Conexão reiniciada');
  }));

  $('tool-reload').addEventListener('click', withBusy($('tool-reload'), async () => {
    setFeedback('tools-feedback', 'Recarregando comandos...');
    const data = await api('/api/tools/reload', { method: 'POST' });
    setFeedback(
      'tools-feedback',
      `Comandos recarregados: ${data.commands}${data.errors?.length ? ` (${data.errors.length} com erro)` : ''}`,
      data.errors?.length ? 'error' : 'ok'
    );
    notify('Comandos recarregados');
  }));

  $('tool-ffmpeg').addEventListener('click', withBusy($('tool-ffmpeg'), async () => {
    const data = await api('/api/overview');
    const ffmpeg = data.diagnostics?.ffmpeg || {};
    setFeedback(
      'tools-feedback',
      ffmpeg.ok ? `ffmpeg ok: ${ffmpeg.version || ffmpeg.binary}` : 'ffmpeg não encontrado no servidor',
      ffmpeg.ok ? 'ok' : 'error'
    );
    notify(ffmpeg.ok ? 'ffmpeg disponível' : 'ffmpeg ausente');
  }));

  $('tool-backup').addEventListener('click', withBusy($('tool-backup'), async () => {
    const data = await api('/api/overview');
    const backup = JSON.stringify({ exportedAt: new Date().toISOString(), settings: data.settings }, null, 2);
    const link = document.createElement('a');
    if (typeof link.click === 'function') {
      link.href = `data:application/json;charset=utf-8,${encodeURIComponent(backup)}`;
      link.download = 'wabot-config.json';
      link.click();
      notify('Backup gerado');
    } else {
      setFeedback('tools-feedback', 'Download indisponível neste navegador.', 'error');
    }
  }));

  $('storage-test').addEventListener('click', withBusy($('storage-test'), async () => {
    const output = $('storage-output');
    output.classList.remove('hidden');
    output.textContent = 'Testando gravação, leitura e exclusão...';
    const response = await fetch('/api/storage/test', { method: 'POST', headers: { 'content-type': 'application/json' } });
    if (response.status === 401) {
      window.location.href = '/painel/login';
      return;
    }
    const data = await response.json();
    const lines = (data.steps || []).map(step => {
      const detail = step.detail === null || step.detail === undefined
        ? ''
        : typeof step.detail === 'string' ? step.detail : JSON.stringify(step.detail);
      return `${step.ok ? '✅' : '❌'} ${step.name} (${step.ms}ms)${detail ? `\n     ${detail}` : ''}`;
    });
    output.textContent = [
      data.ok ? 'Armazenamento funcionando.' : 'O armazenamento falhou em algum passo:',
      `Pasta: ${data.root || '-'} | Formato: ${data.urlForm || 'detectando'}`,
      '',
      ...lines
    ].join('\n');
    notify(data.ok ? 'Armazenamento ok' : 'Falha no armazenamento');
  }));

  $('logs-clear').addEventListener('click', () => {
    $('logs').innerHTML = '';
  });

  $('logs-copy').addEventListener('click', async () => {
    const button = $('logs-copy');
    const text = $('logs').innerText.trim();
    if (!text) {
      button.textContent = 'sem logs';
      setTimeout(() => { button.textContent = 'copiar'; }, 1500);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    button.textContent = 'copiado!';
    setTimeout(() => { button.textContent = 'copiar'; }, 1500);
  });

  $('search').addEventListener('input', event => {
    state.query = String(event.target.value || '').trim().toLowerCase();
    renderOwners(state.owners);
    renderGroups({ available: true, list: state.groups });
  });

  const navButtons = document.querySelectorAll ? [...document.querySelectorAll('.nav button[data-target], .mobile-menu button[data-target]')] : [];
  for (const button of navButtons) {
    button.addEventListener('click', () => {
      const target = button.dataset.target;
      for (const other of navButtons) other.classList.toggle('active', other.dataset.target === target);
      const section = $(target);
      if (section?.scrollIntoView) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      document.body.classList.remove('mobile-drawer-open');
    });
  }

  $('sideToggle').addEventListener('click', () => {
    document.body.classList.toggle('sidebar-collapsed');
  });

  $('mobileHamburger').addEventListener('click', () => {
    document.body.classList.toggle('mobile-drawer-open');
  });

  $('drawerBackdrop').addEventListener('click', () => {
    document.body.classList.remove('mobile-drawer-open');
  });

  $('help-button').addEventListener('click', () => {
    notify('Envie /menu no WhatsApp para ver os comandos disponíveis.');
  });

  window.addEventListener('load', () => {
    setTimeout(() => $('loadingScreen')?.classList.add('done'), 700);
  });
  setTimeout(() => $('loadingScreen')?.classList.add('done'), 1800);

  initTheme();
  refreshOverview({ groups: true });
  refreshMessages();
  refreshLogs();
  setInterval(() => refreshOverview(), 4000);
  setInterval(refreshMessages, 4000);
  setInterval(refreshLogs, 2000);
})();
