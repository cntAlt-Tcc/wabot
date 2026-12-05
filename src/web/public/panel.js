(() => {
  const $ = id => document.getElementById(id);

  const state = {
    lastLogSeq: 0,
    settingsLoaded: false,
    busy: false
  };

  // Precisa existir para todo o painel: o laço de upload usa antes de applyStatus rodar.
  const IMAGE_KINDS = ['menu', 'menumemb', 'menuadm', 'menudono', 'menusalas', 'welcome', 'leave'];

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
    const diff = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
    return `${formatDuration(diff)} atrás`;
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
    if (!response.ok || data.ok === false) {
      throw new Error(data.error || `falha (${response.status})`);
    }
    return data;
  }

  function applyStatus(data) {
    const status = data.status;

    const badge = $('conn-badge');
    badge.textContent = status.connection;
    badge.className = `badge badge-${status.connection}`;

    $('s-connection').textContent = status.connection;
    $('s-number').textContent = status.me?.number || '-';
    $('s-name').textContent = status.me?.name || '-';
    $('s-uptime').textContent = formatDuration(status.uptimeSeconds);
    $('s-memory').textContent = `${status.memoryMb} MB`;
    $('s-messages').textContent = `${status.counters.messagesReceived} ↓ / ${status.counters.messagesSent} ↑`;
    $('s-commands').textContent = String(status.counters.commandsRun);
    $('s-reconnects').textContent = String(status.counters.reconnects);
    $('s-auth').textContent = status.auth.registered ? 'sim' : 'não';
    const saved = status.auth;
    $('s-auth-saved').textContent = saved.savedAt
      ? `${saved.savedRegistered ? 'sim' : 'não'}${saved.savedNumber ? ` (${saved.savedNumber})` : ''}`
      : '-';
    $('s-keepalive').textContent = status.keepAlive.lastPingAt ? ago(status.keepAlive.lastPingAt) : 'nunca';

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
        $('connect-hint').textContent = 'Aguardando conexão. Se o QR não aparecer, clique em "Gerar novo QR".';
      }
    }

    const codeBox = $('pair-code');
    if (status.pairingCode) {
      codeBox.innerHTML = `${status.pairingCode}<small>WhatsApp → Dispositivos conectados → Conectar com número de telefone</small>`;
      codeBox.classList.remove('hidden');
    } else {
      codeBox.classList.add('hidden');
    }

    if (!state.settingsLoaded && data.settings) {
      $('f-botName').value = data.settings.botName || '';
      $('f-ownerName').value = data.settings.ownerName || '';
      $('f-prefix').value = data.settings.prefix || '';
      $('f-ownerNumbers').value = (data.settings.ownerNumbers || []).join(', ');
      $('f-botEnabled').checked = data.settings.botEnabled !== false;
      $('f-selfMode').checked = Boolean(data.settings.selfMode);
      $('f-readMessages').checked = Boolean(data.settings.readMessages);
      $('bot-name').textContent = data.settings.botName || 'WaBot';
      state.settingsLoaded = true;
    }

    if (data.images) {
      for (const kind of IMAGE_KINDS) {
        const status = $(`image-${kind}-status`);
        const clear = $(`image-${kind}-clear`);
        status.textContent = data.images[kind] ? 'Imagem configurada' : 'Sem imagem configurada';
        clear.disabled = !data.images[kind];
      }
    } else if (data.imageError) {
      for (const kind of IMAGE_KINDS) {
        $(`image-${kind}-status`).textContent = 'Não foi possível consultar';
      }
      setFeedback('images-feedback', `Falha ao consultar imagens: ${data.imageError}`, 'error');
    }

    if (data.storage) {
      $('st-root').textContent = data.storage.root;
      const problems = [data.storage.lastError, data.storage.lastFolderError].filter(Boolean);
      $('st-status').textContent = problems.length
        ? `erro: ${problems[0]}`
        : data.storage.ok ? 'ok' : 'verificando';
      $('st-last').textContent = data.storage.lastFlushAt ? ago(data.storage.lastFlushAt) : 'nenhuma ainda';
      const form = data.storage.urlForm || 'detectando';
      const layout = data.storage.layout === 'plano' ? 'layout plano' : 'pastas';
      const limit = data.storage.maxBytes ? ` · ~${data.storage.maxBytes}B/arquivo` : '';
      $('st-form').textContent = `${form} · ${layout}${limit}`;
    }
  }

  function appendLogs(lines) {
    const box = $('logs');
    if (!lines.length) return;
    const atBottom = box.scrollTop + box.clientHeight >= box.scrollHeight - 30;
    for (const line of lines) {
      const element = document.createElement('span');
      element.className = `log-${line.level}`;
      const time = new Date(line.at).toLocaleTimeString('pt-BR');
      element.textContent = `${time} [${line.level}] ${line.message}\n`;
      box.appendChild(element);
      state.lastLogSeq = Math.max(state.lastLogSeq, line.seq || 0);
    }
    while (box.childElementCount > 400) box.removeChild(box.firstChild);
    if (atBottom) box.scrollTop = box.scrollHeight;
  }

  async function refreshStatus() {
    try {
      const data = await api('/api/status');
      applyStatus(data);
    } catch (error) {
      console.warn('status:', error.message);
    }
  }

  let logsInFlight = false;

  // Sem a trava, duas requisições sobrepostas leem o mesmo cursor e o painel
  // mostra a mesma linha várias vezes.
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

  function withBusy(button, fn) {
    return async () => {
      if (state.busy) return;
      state.busy = true;
      button.disabled = true;
      try {
        await fn();
      } finally {
        state.busy = false;
        button.disabled = false;
      }
    };
  }

  $('pair-btn').addEventListener('click', withBusy($('pair-btn'), async () => {
    const number = $('pair-number').value.replace(/\D/g, '');
    if (number.length < 10) {
      setFeedback('connect-feedback', 'Informe DDI + DDD + número (ex: 5511999999999).', 'error');
      return;
    }
    setFeedback('connect-feedback', 'Gerando código de pareamento...');
    try {
      const data = await api('/api/connect/pairing', {
        method: 'POST',
        body: JSON.stringify({ number })
      });
      setFeedback('connect-feedback', `Código gerado: ${data.code}`, 'ok');
      await refreshStatus();
    } catch (error) {
      setFeedback('connect-feedback', `Erro: ${error.message}`, 'error');
    }
  }));

  $('qr-btn').addEventListener('click', withBusy($('qr-btn'), async () => {
    setFeedback('connect-feedback', 'Gerando novo QR Code...');
    try {
      await api('/api/connect/qr', { method: 'POST' });
      setFeedback('connect-feedback', 'QR Code solicitado. Aguarde alguns segundos.', 'ok');
      await refreshStatus();
    } catch (error) {
      setFeedback('connect-feedback', `Erro: ${error.message}`, 'error');
    }
  }));

  $('disconnect-btn').addEventListener('click', withBusy($('disconnect-btn'), async () => {
    if (!window.confirm('Desconectar o WhatsApp e apagar a sessão salva?')) return;
    try {
      await api('/api/disconnect', { method: 'POST' });
      setFeedback('connect-feedback', 'Bot desconectado. Gere um novo QR para conectar outro número.', 'ok');
      await refreshStatus();
    } catch (error) {
      setFeedback('connect-feedback', `Erro: ${error.message}`, 'error');
    }
  }));

  $('settings-form').addEventListener('submit', async event => {
    event.preventDefault();
    const payload = {
      botName: $('f-botName').value.trim(),
      ownerName: $('f-ownerName').value.trim(),
      prefix: $('f-prefix').value.trim(),
      ownerNumbers: $('f-ownerNumbers').value.split(',').map(value => value.replace(/\D/g, '')).filter(Boolean),
      botEnabled: $('f-botEnabled').checked,
      selfMode: $('f-selfMode').checked,
      readMessages: $('f-readMessages').checked
    };
    setFeedback('settings-feedback', 'Salvando...');
    try {
      const data = await api('/api/settings', { method: 'POST', body: JSON.stringify(payload) });
      $('bot-name').textContent = data.settings.botName;
      setFeedback('settings-feedback', 'Configurações salvas.', 'ok');
    } catch (error) {
      setFeedback('settings-feedback', `Erro: ${error.message}`, 'error');
    }
  });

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
      try {
        await api(`/api/settings/images/${kind}`, {
          method: 'POST',
          headers: { 'content-type': file.type },
          body: file
        });
        input.value = '';
        setFeedback('images-feedback', 'Imagem salva no armazenamento remoto.', 'ok');
        await refreshStatus();
      } catch (error) {
        setFeedback('images-feedback', `Erro: ${error.message}`, 'error');
      }
    }));

    clear.addEventListener('click', withBusy(clear, async () => {
      setFeedback('images-feedback', 'Removendo imagem...');
      try {
        await api(`/api/settings/images/${kind}`, { method: 'DELETE' });
        setFeedback('images-feedback', 'Imagem removida.', 'ok');
        await refreshStatus();
      } catch (error) {
        setFeedback('images-feedback', `Erro: ${error.message}`, 'error');
      }
    }));
  }

  $('storage-test').addEventListener('click', withBusy($('storage-test'), async () => {
    const output = $('storage-output');
    output.classList.remove('hidden');
    output.textContent = 'Testando gravação, leitura e exclusão...';

    try {
      const response = await fetch('/api/storage/test', {
        method: 'POST',
        headers: { 'content-type': 'application/json' }
      });
      if (response.status === 401) {
        window.location.href = '/painel/login';
        return;
      }
      const data = await response.json();
      const lines = (data.steps || []).map(step => {
        const icon = step.ok ? '✅' : '❌';
        const raw = step.detail;
        const text = raw === null || raw === undefined
          ? ''
          : typeof raw === 'string' ? raw : JSON.stringify(raw);
        return `${icon} ${step.name} (${step.ms}ms)${text ? `\n     ${text}` : ''}`;
      });
      output.textContent = [
        data.ok ? 'Armazenamento funcionando.' : 'O armazenamento falhou em algum passo:',
        `Pasta: ${data.root || '-'} | Formato: ${data.urlForm || 'detectando'}`,
        '',
        ...lines
      ].join('\n');
    } catch (error) {
      output.textContent = `❌ ${error.message}`;
    }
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
      // Fora de HTTPS a API de área de transferência não existe: cópia manual.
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

  refreshStatus();
  refreshLogs();
  setInterval(refreshStatus, 3000);
  setInterval(refreshLogs, 2000);
})();
