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
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(botName)} · Painel</title>
  <link rel="stylesheet" href="/static/panel.css?v=7" />
</head>
<body>
  <header class="topbar">
    <div class="brand">
      <span class="brand-icon">🤖</span>
      <div>
        <strong id="bot-name">${escapeHtml(botName)}</strong>
        <small>painel de controle</small>
      </div>
    </div>
    <div class="topbar-right">
      <span id="conn-badge" class="badge badge-offline">offline</span>
      <form method="post" action="/painel/logout"><button class="ghost" type="submit">Sair</button></form>
    </div>
  </header>

  <main>
    <section class="grid">
      <article class="card stat">
        <h2>Status</h2>
        <div class="stat-row"><span>Conexão</span><strong id="s-connection">-</strong></div>
        <div class="stat-row"><span>Número</span><strong id="s-number">-</strong></div>
        <div class="stat-row"><span>Nome</span><strong id="s-name">-</strong></div>
        <div class="stat-row"><span>Online há</span><strong id="s-uptime">-</strong></div>
        <div class="stat-row"><span>Memória</span><strong id="s-memory">-</strong></div>
        <div class="stat-row"><span>Mensagens</span><strong id="s-messages">-</strong></div>
        <div class="stat-row"><span>Comandos</span><strong id="s-commands">-</strong></div>
        <div class="stat-row"><span>Reconexões</span><strong id="s-reconnects">-</strong></div>
        <div class="stat-row"><span>Sessão salva</span><strong id="s-auth">-</strong></div>
        <div class="stat-row"><span>Sessão na API</span><strong id="s-auth-saved">-</strong></div>
        <div class="stat-row"><span>Último ping</span><strong id="s-keepalive">-</strong></div>
      </article>

      <article class="card connect">
        <h2>Conectar número</h2>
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

        <div class="actions">
          <button id="qr-btn" class="ghost" type="button">Gerar novo QR</button>
          <button id="disconnect-btn" class="danger" type="button">Desconectar</button>
        </div>
        <p id="connect-feedback" class="feedback"></p>
      </article>
    </section>

    <section class="grid">
      <article class="card">
        <h2>Configurações</h2>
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
        <p class="hint">Dica: envie <code>/id</code> no WhatsApp para descobrir seu número e cole em "Donos".</p>
      </article>

      <article class="card logs-card">
        <h2>Logs
          <span class="logs-actions">
            <button id="logs-copy" class="ghost tiny" type="button">copiar</button>
            <button id="logs-clear" class="ghost tiny" type="button">limpar</button>
          </span>
        </h2>
        <pre id="logs" class="logs"></pre>
      </article>
    </section>

    <section class="card">
      <h2>Imagens do WhatsApp</h2>
      <p class="muted">As imagens são salvas na API remota e permanecem disponíveis após reinícios da Render. Boas-vindas e saída usam a mesma imagem em todos os grupos.</p>
      <div class="image-settings">
        <div class="image-setting">
          <label for="image-menu-file">Imagem do menu</label>
          <input id="image-menu-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-menu-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-menu-upload">Enviar</button>
            <button type="button" class="ghost" id="image-menu-clear">Remover</button>
          </div>
        </div>
        <div class="image-setting">
          <label for="image-menumemb-file">Imagem do menu de membros</label>
          <input id="image-menumemb-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-menumemb-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-menumemb-upload">Enviar</button>
            <button type="button" class="ghost" id="image-menumemb-clear">Remover</button>
          </div>
        </div>
        <div class="image-setting">
          <label for="image-menuadm-file">Imagem do menu de admin</label>
          <input id="image-menuadm-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-menuadm-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-menuadm-upload">Enviar</button>
            <button type="button" class="ghost" id="image-menuadm-clear">Remover</button>
          </div>
        </div>
        <div class="image-setting">
          <label for="image-menudono-file">Imagem do menu do dono</label>
          <input id="image-menudono-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-menudono-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-menudono-upload">Enviar</button>
            <button type="button" class="ghost" id="image-menudono-clear">Remover</button>
          </div>
        </div>
        <div class="image-setting">
          <label for="image-menusalas-file">Imagem do menu de salas</label>
          <input id="image-menusalas-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-menusalas-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-menusalas-upload">Enviar</button>
            <button type="button" class="ghost" id="image-menusalas-clear">Remover</button>
          </div>
        </div>
        <div class="image-setting">
          <label for="image-welcome-file">Imagem de boas-vindas</label>
          <input id="image-welcome-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-welcome-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-welcome-upload">Enviar</button>
            <button type="button" class="ghost" id="image-welcome-clear">Remover</button>
          </div>
        </div>
        <div class="image-setting">
          <label for="image-leave-file">Imagem de saída</label>
          <input id="image-leave-file" type="file" accept="image/jpeg,image/png,image/webp" />
          <span id="image-leave-status" class="muted">Verificando...</span>
          <div class="actions">
            <button type="button" id="image-leave-upload">Enviar</button>
            <button type="button" class="ghost" id="image-leave-clear">Remover</button>
          </div>
        </div>
      </div>
      <p id="images-feedback" class="feedback"></p>
      <p class="hint">Limite: 2 MB por imagem. Cada menu tem a sua imagem. Pelo WhatsApp: <code>.fotomenu menu</code>, <code>.fotomenu membros</code>, <code>.fotomenu admin</code>, <code>.fotomenu dono</code>, <code>.fotomenu salas</code> marcando a imagem.</p>
    </section>

    <section class="card storage">
      <h2>Armazenamento (apifile)</h2>
      <div class="stat-row"><span>Pasta remota</span><strong id="st-root">-</strong></div>
      <div class="stat-row"><span>Status</span><strong id="st-status">-</strong></div>
      <div class="stat-row"><span>Última gravação</span><strong id="st-last">-</strong></div>
      <div class="stat-row"><span>Formato de URL</span><strong id="st-form">-</strong></div>
      <div class="actions">
        <button type="button" class="ghost" id="storage-test">Testar armazenamento</button>
      </div>
      <pre class="logs hidden" id="storage-output" style="height:auto;max-height:220px;margin-top:12px"></pre>
      <p class="hint">Todo o estado (sessão do WhatsApp, configurações, grupos, AFK e logs) é gravado nessa pasta porque o disco do Render é efêmero. Se algo falhar, o teste acima mostra exatamente qual passo e qual URL.</p>
    </section>
  </main>

  <script src="/static/panel.js?v=9"></script>
</body>
</html>`;
}

export default { loginPage, panelPage };
