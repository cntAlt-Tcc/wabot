function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function loginPage({ error = '', publicUrl = '' } = {}) {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Painel do WaBot</title>
  <style>
    :root { color-scheme: dark; }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; display: grid; place-items: center;
      background: radial-gradient(circle at 20% 0%, #123 0%, #070b12 55%, #04060a 100%);
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      color: #e6edf7; padding: 24px;
    }
    .card {
      width: 100%; max-width: 380px; background: #0d1520; border: 1px solid #1e2c3d;
      border-radius: 18px; padding: 32px; box-shadow: 0 24px 60px rgba(0,0,0,.45);
    }
    .logo { width: 46px; height: 46px; border-radius: 14px; display: grid; place-items: center;
      background: linear-gradient(135deg, #22c55e, #0ea5e9); font-size: 24px; margin-bottom: 18px; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    p.sub { margin: 0 0 24px; color: #8fa3ba; font-size: 14px; }
    label { display: block; font-size: 13px; color: #a9bcd1; margin-bottom: 8px; }
    input[type=password] {
      width: 100%; padding: 13px 14px; border-radius: 11px; border: 1px solid #24374b;
      background: #08101a; color: #e6edf7; font-size: 15px; outline: none;
    }
    input[type=password]:focus { border-color: #0ea5e9; box-shadow: 0 0 0 3px rgba(14,165,233,.18); }
    button {
      width: 100%; margin-top: 16px; padding: 13px; border: 0; border-radius: 11px;
      background: linear-gradient(135deg, #22c55e, #16a34a); color: #04120a;
      font-weight: 700; font-size: 15px; cursor: pointer;
    }
    button:hover { filter: brightness(1.08); }
    .error { margin-top: 14px; background: #3a1116; border: 1px solid #7f1d1d; color: #fca5a5;
      padding: 10px 12px; border-radius: 10px; font-size: 13px; }
    footer { margin-top: 22px; font-size: 12px; color: #5f7288; text-align: center; }
  </style>
</head>
<body>
  <form class="card" method="post" action="/painel/login">
    <div class="logo">🤖</div>
    <h1>Painel do WaBot</h1>
    <p class="sub">Entre com a senha do painel definida em <code>CONFIG_PANEL_PASSWORD</code>.</p>
    <label for="password">Senha</label>
    <input id="password" name="password" type="password" autocomplete="current-password" required autofocus />
    <button type="submit">Entrar</button>
    ${error ? `<div class="error">${escapeHtml(error)}</div>` : ''}
    <footer>${escapeHtml(publicUrl || '')}</footer>
  </form>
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
  <meta name="theme-color" content="#e8e8ea" />
  <title>${escapeHtml(botName)} · Painel</title>
  <link rel="stylesheet" href="/static/panel.css?v=9" />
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

<script src="/static/panel.js?v=10"></script>
</body>
</html>`;
}

export default { loginPage, panelPage };
