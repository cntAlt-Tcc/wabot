function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function loginPage({ error = '', publicUrl = '', botName = 'WaBot' } = {}) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" content="#0b0b0d" />
  <title>Entrar · ${escapeHtml(botName)}</title>
  <script>
    try {
      var saved = localStorage.getItem('wabot-theme');
      var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    } catch (error) {}
  </script>
  <style>
    :root{color-scheme:light;--bg:#e9e9eb;--panel:#fff;--text:#171719;--muted:#71717a;--line:#e4e4e7;--field:#f7f7f8;--btn-bg:#171719;--btn-fg:#fff;--error-bg:#f7e3de;--error-fg:#9c4a35;--glow-a:#c9d6ff;--glow-b:#e7d6ff;--shadow:0 30px 70px #1d1d1f1a}
    [data-theme=dark]{color-scheme:dark;--bg:#0b0b0d;--panel:#151518;--text:#ececef;--muted:#8b8b93;--line:#26262b;--field:#1b1b1f;--btn-bg:#f2f2f4;--btn-fg:#141416;--error-bg:#3d2320;--error-fg:#f0907a;--glow-a:#1b2a4a;--glow-b:#2a1b3d;--shadow:0 30px 70px #00000066}
    *{box-sizing:border-box}
    body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:var(--bg);color:var(--text);font-family:Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;position:relative;overflow:hidden;transition:background .25s,color .25s}
    body:before{content:"";position:absolute;width:min(760px,130%);aspect-ratio:1;border-radius:50%;top:-32%;left:-12%;pointer-events:none;background:radial-gradient(circle at 32% 32%,var(--glow-a),transparent 62%),radial-gradient(circle at 68% 68%,var(--glow-b),transparent 58%);filter:blur(18px);opacity:.9}
    .card{position:relative;width:100%;max-width:392px;background:var(--panel);border:1px solid var(--line);border-radius:22px;padding:30px;box-shadow:var(--shadow);animation:rise .5s cubic-bezier(.2,.8,.2,1) both}
    .brand{display:flex;align-items:center;gap:11px;margin-bottom:22px}
    .logo{width:42px;height:42px;border-radius:13px;display:grid;place-items:center;background:var(--btn-bg);color:var(--btn-fg)}
    .logo svg{width:23px;height:23px}
    .brand strong{font-size:15px;letter-spacing:-.2px}
    .brand small{display:block;font-size:10px;color:var(--muted);letter-spacing:1.1px;text-transform:uppercase;margin-top:2px}
    h1{font-size:22px;letter-spacing:-.6px;margin:0 0 6px}
    .sub{margin:0 0 22px;font-size:13px;color:var(--muted);line-height:1.55}
    .sub code{background:var(--field);border:1px solid var(--line);border-radius:6px;padding:1px 5px;font-size:11px}
    label{display:block;font-size:12px;color:var(--muted);margin-bottom:7px}
    .field{position:relative}
    input{width:100%;padding:13px 46px 13px 14px;border-radius:12px;border:1px solid var(--line);background:var(--field);color:var(--text);font-size:15px;outline:none;transition:border-color .2s,box-shadow .2s,background .25s}
    input:focus{border-color:var(--muted);box-shadow:0 0 0 3px #7f7f8a22}
    .eye{position:absolute;right:8px;top:50%;transform:translateY(-50%);border:0;background:transparent;color:var(--muted);width:32px;height:32px;border-radius:9px;display:grid;place-items:center;cursor:pointer;transition:background .2s,color .2s}
    .eye svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
    .eye svg.off{display:none}
    .eye.showing svg.on{display:none}
    .eye.showing svg.off{display:block}
    .eye:hover{background:var(--field);color:var(--text)}
    button[type=submit]{width:100%;margin-top:18px;padding:13px;border:0;border-radius:12px;background:var(--btn-bg);color:var(--btn-fg);font-weight:700;font-size:15px;cursor:pointer;transition:transform .15s,filter .2s}
    button[type=submit]:active{transform:scale(.985)}
    .error{margin-top:14px;background:var(--error-bg);color:var(--error-fg);padding:11px 13px;border-radius:11px;font-size:13px;animation:rise .3s ease both}
    footer{margin-top:20px;font-size:11px;color:var(--muted);text-align:center;word-break:break-all}
    @keyframes rise{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}
    @media(max-width:420px){.card{padding:24px;border-radius:18px}h1{font-size:20px}}
    @media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
  </style>
</head>
<body>
  <form class="card" method="post" action="/painel/login">
    <div class="brand">
      <div class="logo"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7.5" width="17" height="11.5" rx="3.5"/><path d="M12 3.5v4"/><circle cx="12" cy="3" r="1.1"/><path d="M9 12.5v1.6M15 12.5v1.6"/></svg></div>
      <div><strong>${escapeHtml(botName)}</strong><small>Painel</small></div>
    </div>
    <h1>Entrar no painel</h1>
    <p class="sub">Informe a senha definida em <code>CONFIG_PANEL_PASSWORD</code>.</p>
    <label for="password">Senha</label>
    <div class="field">
      <input id="password" name="password" type="password" autocomplete="current-password" required autofocus placeholder="••••••••" />
      <button type="button" class="eye" id="eye" aria-label="Mostrar senha" title="Mostrar senha">
        <svg class="on" viewBox="0 0 24 24"><path d="M1.5 12S5.5 4.5 12 4.5 22.5 12 22.5 12 18.5 19.5 12 19.5 1.5 12 1.5 12z"/><circle cx="12" cy="12" r="3.1"/></svg>
        <svg class="off" viewBox="0 0 24 24"><path d="M17.9 17.9A10 10 0 0 1 12 19.5C5.5 19.5 1.5 12 1.5 12a18.4 18.4 0 0 1 5.1-5.9M9.9 4.7A9.1 9.1 0 0 1 12 4.5c6.5 0 10.5 7.5 10.5 7.5a18.5 18.5 0 0 1-2.2 3.2M13.4 13.4a3.1 3.1 0 1 1-4.3-4.4"/><path d="M2 2l20 20"/></svg>
      </button>
    </div>
    <button type="submit">Entrar</button>
    ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
    <footer>${escapeHtml(publicUrl || '')}</footer>
  </form>
  <script>
    var field = document.getElementById('password');
    var eye = document.getElementById('eye');
    eye.addEventListener('click', function () {
      var hidden = field.type === 'password';
      field.type = hidden ? 'text' : 'password';
      eye.classList.toggle('showing', hidden);
      eye.setAttribute('aria-label', hidden ? 'Ocultar senha' : 'Mostrar senha');
      eye.setAttribute('title', hidden ? 'Ocultar senha' : 'Mostrar senha');
      field.focus();
    });
  </script>
</body>
</html>`;
}

export function panelPage({ botName = 'WaBot' } = {}) {
  const imageKinds = [
    ['menu', 'Menu'],
    ['menumemb', 'Menu de membros'],
    ['menuadm', 'Menu de admin'],
    ['menudono', 'Menu do dono'],
    ['menusalas', 'Menu de salas'],
    ['welcome', 'Boas-vindas'],
    ['leave', 'Saída']
  ];

  const imageFields = imageKinds.map(([kind, label]) => `
        <div class="image-setting">
          <label for="image-${kind}-file">${escapeHtml(label)}</label>
          <input id="image-${kind}-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-${kind}-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-${kind}-upload">Enviar</button>
            <button type="button" class="ghost" id="image-${kind}-clear">Remover</button>
          </div>
        </div>`).join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="theme-color" id="theme-color" content="#e8e8ea" />
  <title>${escapeHtml(botName)} · Painel</title>
  <script>
    try {
      var saved = localStorage.getItem('wabot-theme');
      var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    } catch (error) {}
  </script>
  <link rel="stylesheet" href="/static/panel.css?v=12" />
</head>
<body>
<div class="app">
  <aside class="sidebar" id="sidebar">
    <div class="brand-row">
      <div class="brand" id="bot-name">${escapeHtml(botName)}</div>
      <button class="side-toggle" id="sideToggle" aria-label="Recolher menu" title="Recolher menu">‹</button>
    </div>
    <nav class="nav" aria-label="Menu principal">
      <button class="active" data-target="overview"><span class="ico">⌂</span>Visão geral</button>
      <button data-target="mensagens"><span class="ico">✉</span>Mensagens</button>
      <button data-target="conexao"><span class="ico">⌁</span>Conexão</button>
      <button data-target="donos"><span class="ico">♙</span>Donos</button>
      <button data-target="grupos"><span class="ico">▥</span>Grupos</button>
      <button data-target="config"><span class="ico">⚙</span>Configurações</button>
      <button data-target="imagens"><span class="ico">▣</span>Imagens</button>
      <button data-target="ferramentas"><span class="ico">✦</span>Ferramentas</button>
      <button data-target="logs-panel"><span class="ico">≡</span>Logs</button>
    </nav>
    <div class="promo">
      <strong>Status do bot</strong>
      <p><span id="promo-connection">offline</span> · <span id="promo-number">sem número</span></p>
      <button id="promo-refresh" type="button">Atualizar</button>
    </div>
    <nav class="nav bottom">
      <button id="theme-toggle" type="button" aria-pressed="false"><span class="ico" id="theme-icon">☾</span><span id="theme-label">Tema escuro</span></button>
      <button id="help-button"><span class="ico">◉</span>Ajuda</button>
      <form method="post" action="/painel/logout"><button type="submit"><span class="ico">⇥</span>Sair</button></form>
    </nav>
  </aside>

  <main class="main">
    <header class="topbar">
      <button class="mobile-hamburger" id="mobileHamburger" aria-label="Abrir menu" aria-expanded="false">☰</button>
      <h1 class="page-title">Painel</h1>
      <label class="search"><span>⌕</span><input id="search" placeholder="Buscar grupo ou dono..." aria-label="Pesquisar" /></label>
      <button class="round" id="refresh" aria-label="Atualizar dados" title="Atualizar dados">⟳</button>
      <div class="avatar" id="avatar" title="${escapeHtml(botName)}">🤖</div>
    </header>

    <div class="filters">
      <span id="conn-badge" class="badge badge-offline">offline</span>
      <span class="pill" id="filters-uptime">online há <b id="kpi-uptime">-</b></span>
      <span class="pill" id="filters-groups">grupos <b id="kpi-groups">-</b></span>
      <span class="date" id="filters-updated">—</span>
    </div>

    <section class="stats" id="overview">
      <article class="stat dark">
        <div class="stat-label">Conexão</div>
        <div class="stat-value" id="s-connection">-</div>
        <div class="change"><b id="s-name">-</b> &nbsp;·&nbsp; <span id="s-number">-</span></div>
      </article>
      <article class="stat">
        <div class="stat-label">Mensagens</div>
        <div class="stat-value" id="kpi-messages">0</div>
        <div class="change" id="s-messages">-</div>
      </article>
      <article class="stat">
        <div class="stat-label">Comandos</div>
        <div class="stat-value" id="kpi-commands">0</div>
        <div class="change">executados nesta instância</div>
      </article>
      <article class="stat">
        <div class="stat-label">Reconexões</div>
        <div class="stat-value" id="s-reconnects">0</div>
        <div class="change">desde o último deploy</div>
      </article>
    </section>

    <section class="middle">
      <article class="panel">
        <div class="panel-head"><h2>Mensagens por hora</h2><span class="muted" id="chart-total">—</span></div>
        <div class="chart-wrap">
          <div class="yaxis" id="chart-yaxis"><span>10</span><span>5</span><span>0</span></div>
          <div class="bars" id="chart-bars"></div>
        </div>
      </article>

      <article class="panel calendar-panel">
        <div class="panel-head"><h2>Sessão</h2><span class="muted" id="s-auth">-</span></div>
        <div class="stat-row"><span>Sessão na API</span><strong id="s-auth-saved">-</strong></div>
        <div class="stat-row"><span>Memória</span><strong id="s-memory">-</strong></div>
        <div class="stat-row"><span>Último ping</span><strong id="s-keepalive">-</strong></div>
        <div class="stat-row"><span>Uptime</span><strong id="s-uptime">-</strong></div>
        <div class="growth">
          <div><strong>Estabilidade</strong><small id="health-caption">sem quedas</small></div>
          <div class="ring" id="health-ring"><span id="health-value">100%</span></div>
        </div>
      </article>
    </section>

    <section class="panel chat-panel" id="mensagens">
      <div class="panel-head">
        <h2>Últimas mensagens</h2>
        <span class="muted" id="chat-updated">últimas 10 lidas</span>
      </div>
      <div class="wa">
        <header class="wa-head">
          <div class="wa-avatar" id="chat-avatar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3.5" y="7.5" width="17" height="11.5" rx="3.5"/><path d="M12 3.5v4"/><circle cx="12" cy="3" r="1.1"/><path d="M9 12.5v1.6M15 12.5v1.6"/></svg></div>
          <div class="wa-who">
            <strong id="chat-title">WhatsApp</strong>
            <small id="chat-sub">aguardando mensagens</small>
          </div>
          <span class="wa-count" id="chat-count">0</span>
        </header>
        <div class="wa-body" id="chat-body">
          <p class="wa-empty">Nada por aqui ainda. Assim que o bot receber uma mensagem, ela aparece nesta tela.</p>
        </div>
      </div>
    </section>

    <section class="panel connect" id="conexao">
      <div class="panel-head">
        <h2>Conectar número</h2>
        <div class="table-actions">
          <button id="qr-btn" class="ghost tiny" type="button" title="Gerar novo QR">QR</button>
          <button id="disconnect-btn" class="danger tiny" type="button">Desconectar</button>
        </div>
      </div>
      <p class="muted" id="connect-hint">Escaneie o QR Code com o WhatsApp ou use o código de pareamento.</p>
      <div id="qr-wrap" class="qr-wrap hidden">
        <img id="qr-image" alt="QR Code do WhatsApp" />
        <small id="qr-updated"></small>
      </div>
      <div class="pairing">
        <label for="pair-number">Número (DDI + DDD + número)</label>
        <div class="row">
          <input id="pair-number" type="tel" placeholder="5511999999999" inputmode="numeric" />
          <button id="pair-btn" type="button">Gerar código</button>
        </div>
        <div id="pair-code" class="pair-code hidden"></div>
      </div>
      <p id="connect-feedback" class="feedback"></p>
    </section>

    <section class="grid-2">
      <article class="panel table-panel" id="donos">
        <div class="table-head">
          <h2>Donos <span class="muted" id="owners-count"></span></h2>
          <div class="table-actions"><button id="owners-refresh" aria-label="Atualizar donos">⟳</button></div>
        </div>
        <form class="inline-form" id="owner-add-form">
          <input id="owner-number-input" type="tel" inputmode="numeric" placeholder="Adicionar dono: 5511999999999" />
          <button type="submit">Adicionar</button>
        </form>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Número</th><th>Papel</th><th></th></tr></thead>
            <tbody id="owners-body"></tbody>
          </table>
        </div>
        <p id="owners-feedback" class="feedback"></p>
      </article>

      <article class="panel table-panel" id="grupos">
        <div class="table-head">
          <h2>Grupos <span class="muted" id="groups-count"></span></h2>
          <div class="table-actions">
            <button id="groups-refresh" aria-label="Atualizar grupos">⟳</button>
          </div>
        </div>
        <div class="table-scroll">
          <table>
            <thead><tr><th>Grupo</th><th>Membros</th><th>Admins</th><th>Bot</th><th>Uptime</th><th></th></tr></thead>
            <tbody id="groups-body"></tbody>
          </table>
        </div>
        <p id="groups-feedback" class="feedback"></p>
      </article>
    </section>

    <section class="grid-2">
      <article class="panel" id="config">
        <div class="panel-head"><h2>Configurações</h2></div>
        <form id="settings-form">
          <label>Nome do bot <input name="botName" id="f-botName" maxlength="40" /></label>
          <label>Nome do dono (no menu) <input name="ownerName" id="f-ownerName" maxlength="40" /></label>
          <label>Prefixo <input name="prefix" id="f-prefix" maxlength="3" /></label>
          <label>Donos (números separados por vírgula)
            <input name="ownerNumbers" id="f-ownerNumbers" placeholder="5511999999999, 5521988888888" />
          </label>
          <label class="check"><input type="checkbox" name="botEnabled" id="f-botEnabled" /> Bot ligado (desligado = só donos usam comandos)</label>
          <label class="check"><input type="checkbox" name="selfMode" id="f-selfMode" /> Responder aos próprios comandos (modo self)</label>
          <label class="check"><input type="checkbox" name="readMessages" id="f-readMessages" /> Marcar mensagens como lidas</label>
          <button type="submit">Salvar configurações</button>
          <p id="settings-feedback" class="feedback"></p>
        </form>
        <p class="hint">Dica: envie <code>/id</code> no WhatsApp para descobrir seu número.</p>
      </article>

      <article class="panel" id="ferramentas">
        <div class="panel-head"><h2>Ferramentas</h2></div>
        <div class="tools">
          <button id="tool-restart" type="button">Reiniciar conexão</button>
          <button id="tool-reload" type="button">Recarregar comandos</button>
          <button id="tool-ffmpeg" type="button">Testar ffmpeg</button>
          <button id="tool-backup" type="button">Baixar configurações</button>
          <button id="storage-test" type="button">Testar armazenamento</button>
        </div>
        <p id="tools-feedback" class="feedback"></p>
        <pre class="logs hidden" id="storage-output"></pre>
        <h3 class="diag-title">Diagnóstico</h3>
        <div class="stat-row"><span>Node</span><strong id="diag-node">-</strong></div>
        <div class="stat-row"><span>ffmpeg</span><strong id="diag-ffmpeg">-</strong></div>
        <div class="stat-row"><span>Comandos</span><strong id="diag-commands">-</strong></div>
        <div class="stat-row"><span>Instância</span><strong id="diag-instance">-</strong></div>
        <div class="stat-row"><span>Memória</span><strong id="diag-memory">-</strong></div>
        <div class="stat-row"><span>Armazenamento</span><strong id="diag-storage">-</strong></div>
      </article>
    </section>

    <section class="panel" id="imagens">
      <div class="panel-head"><h2>Imagens do WhatsApp</h2></div>
      <p class="muted">As imagens ficam na API remota e sobrevivem aos reinícios da Render. Boas-vindas e saída usam a mesma imagem em todos os grupos.</p>
      <div class="image-settings">${imageFields}
      </div>
      <p id="images-feedback" class="feedback"></p>
      <p class="hint">Limite: 2 MB por imagem. Pelo WhatsApp: <code>.fotomenu menu</code>, <code>.fotomenu membros</code>, <code>.fotomenu admin</code>, <code>.fotomenu dono</code>, <code>.fotomenu salas</code> marcando a imagem.</p>
    </section>

    <section class="panel storage" id="logs-panel">
      <div class="panel-head">
        <h2>Logs</h2>
        <div class="table-actions">
          <button id="logs-copy" class="ghost tiny" type="button">copiar</button>
          <button id="logs-clear" class="ghost tiny" type="button">limpar</button>
        </div>
      </div>
      <pre id="logs" class="logs"></pre>
      <div class="storage-foot">
        <span>Pasta remota: <b id="st-root">-</b></span>
        <span>Status: <b id="st-status">-</b></span>
        <span>Última gravação: <b id="st-last">-</b></span>
        <span>Formato: <b id="st-form">-</b></span>
      </div>
    </section>
  </main>
</div>

<div class="drawer-backdrop" id="drawerBackdrop"></div>
<div class="loading-screen" id="loadingScreen" aria-live="polite">
  <div class="loader-brand">${escapeHtml(botName)}<span>.</span></div>
  <div class="loader-spinner"></div>
  <div class="loader-caption">Carregando o painel</div>
  <div class="loader-track"><span></span></div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>

<nav class="mobile-menu" aria-label="Menu mobile">
  <button class="active" data-target="overview">⌂<small>Geral</small></button>
  <button data-target="conexao">⌁<small>Conectar</small></button>
  <button data-target="grupos">▥<small>Grupos</small></button>
  <button data-target="ferramentas">✦<small>Tools</small></button>
  <button data-target="logs-panel">≡<small>Logs</small></button>
</nav>

<script src="/static/panel.js?v=13"></script>
</body>
</html>`;
}

export default { loginPage, panelPage };
