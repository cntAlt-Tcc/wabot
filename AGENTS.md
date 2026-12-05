# AGENTS.md

## Projeto

Bot de WhatsApp (Baileys 7, ESM) que roda como processo longo no **Render free**.
Um único processo Express serve o painel web e mantém o socket do WhatsApp.
**Todo** estado persistente vive na API apifile (Telegram por baixo) em `/wabot`,
porque o disco do Render é efêmero. Não existe banco local.

## Comandos

- `npm start` — sobe `src/index.js` (Express + socket do WhatsApp).
- `npm test` — suíte `node --test` com uma API apifile falsa (`test/fake-api.js`).
- `node --check src/<arquivo>.js` — checagem de sintaxe rápida.

## Arquitetura

- `src/index.js` — entrada: valida env, sobe o servidor, inicia os serviços,
  trata `SIGTERM`/`SIGINT` gravando tudo antes de sair.
- `src/config.js` — env + defaults. `validateConfig()` falha rápido se faltar
  credencial de armazenamento ou senha do painel.
- `src/storage.js` — cliente da apifile. `request()` centraliza timeout
  (`CONFIG_STORAGE_TIMEOUT_MS`), retry de GET e renovação em 401. `login()` é
  single-flight: sem isso o boot dispara dezenas de logins e todos estouram
  juntos num host frio. **Nunca** chame `fetch` para a API fora daqui.
  Contrato: a API grava a chave exatamente como veio no body (`/wabot/x`) e
  o GET/PUT usa o path da URL. Em produção isso deu "arquivo existe mas 404":
  criar funcionava (POST) e atualizar não (PUT), porque nenhuma URL alcançava
  a chave. Por isso `fileUrlForms()` tem três formas — `/api/files//wabot/x`
  (barra dupla, mantém a barra inicial), `%2Fwabot%2Fx` e `wabot/x` — e
  `createAndVerify()` lê o arquivo de volta depois de criar para descobrir
  qual funciona, trocando o formato do body se necessário. `fileOperation()`
  percorre as formas e memoriza a que respondeu; `createFile()` e `ensureFolder()` tentam as rotas com e sem barra
  final; e `ensureFolderTree()` cria a cadeia de pastas antes de gravar. Se o
  host recusar subpastas, `writeFile()` cai para o layout plano
  (`/wabot/auth_creds.json`) e `readFile()` procura nos dois layouts.
  O GET devolve o texto dentro de `data.content` — é o que o bot do Discord
  (`cntAlt-Tcc/Anti-Raid`, que roda em produção com esta API) faz em
  `parseJsonContent`: `value.content`, depois `value.data`. Comparar a
  resposta crua com o que foi gravado dá falso negativo. Se vier só metadados
  com `chunks`, `textOf()` baixa por `/api/download/{path}`.
  A conferência pós-criação **não bloqueia** a gravação: se ela falhar, o
  arquivo existe e o aviso vai para `storageStatus.verifyError`.
  `POST /api/storage/test` faz o round-trip completo (gravar, ler, atualizar,
  reler, apagar) e é a primeira coisa a rodar quando aparecer erro.
- A API recusa arquivo grande com 413 (o `pre-key.json` do Baileys passa de
  60 KB). `detectLimit()` mede o teto no boot (1 KB dobrando até falhar) e
  guarda em `/wabot/limits.json`; `writeFile()` fatia o conteúdo em
  `<nome>.<geração>.partN`, grava o manifesto no arquivo original por último
  (a geração nova só vale depois disso) e apaga a geração anterior;
  `readFile()` remonta. Um 413 em produção reduz o teto pela metade e refaz a gravação.
  Nunca grave documento grande com `writeRaw()` — ele não fatia.
- `src/remote-auth-state.js` — `AuthenticationState` do Baileys persistido na
  API. Credenciais em `auth/creds.json`; chaves agrupadas por categoria em
  `auth/keys/<tipo>.json`. Gravações são agrupadas (debounce) porque o
  `keys.set` do Baileys dispara dezenas de vezes por lote; falha mantém o
  documento sujo e repete com backoff. `flushNow()` é usado no SIGTERM, ao
  abrir conexão e no `clear()`.
- `src/connection.js` — ciclo do socket: `startConnection`, reconexão com
  backoff, `requestPairingCode`, `restartForQr`, `logout`, `stopConnection`.
  Um socket antigo pode continuar emitindo eventos; `handleConnectionUpdate`
  ignora tudo que não venha do socket atual. `loggedOut` limpa a sessão e
  **não** reconecta (precisa parear de novo pelo painel).
- `src/handler.js` — pipeline de `messages.upsert`: filtra status/broadcast,
  desembrulha ephemeral/viewOnce, extrai texto, resolve remetente, aplica
  regras do grupo (mute, anti-link, somente admins), respostas automáticas,
  trata AFK e chama o roteador. `group-participants.update` envia mensagens
  de entrada e saída.
- `src/commands.js` — carrega `src/commands/<escopo>/*.js`. **O escopo vem da
  pasta** (`member`, `admin`, `owner`) e é aplicado pelo roteador; o comando
  não repete a checagem. Aliases duplicados são erro de carregamento.
- `src/dispatch.js` — parsing de prefixo, `checkPermission` e execução, com
  erro do handler virando resposta amigável.
- `src/utils/document.js` — `createDocument(name, defaults)`: cache em memória,
  escrita serializada em background, retry com backoff, `flushAllDocuments()`
  para o shutdown e `flushNow()` para gravações que precisam confirmar a
  persistência antes de responder. **Toda** persistência passa por aqui (ou pelo
  `remote-auth-state`).
- `src/utils/images.js` — persiste imagens JPEG/PNG/WebP do menu, boas-vindas e
  saída em documentos remotos separados; o disco efêmero da Render não é usado.
- `src/utils/group-images.js` — persiste fotos de boas-vindas e saída específicas
  por grupo; elas substituem a imagem global configurada no painel.
- `src/utils/media.js` — baixa mídia recebida pelo próprio WhatsApp com limite de
  tamanho e processa imagens em memória para figurinhas e memes; não copia mídia
  de visualização única.
- `src/web/app.js` — rotas: `/`, `/on` (keep-alive + start), `/painel`,
  `/painel/login`, `/painel/logout`, `/api/status`, `/api/logs`,
  `/api/settings`, `/api/settings/images/:kind`, `/api/connect/pairing`,
  `/api/connect/qr`, `/api/disconnect`. Tudo exceto login/health exige cookie
  assinado.
- `src/web/auth.js` — cookie HMAC (`exp.assinatura`), comparação de senha em
  tempo constante, rate limit de login por IP em memória.
- `src/web/public/` — CSS e JS do painel (polling de status/logs a cada 2–3s).

## Convenções

- pt-BR em tudo que o usuário vê (mensagens, painel, docs).
- Sem comentários que repetem o código. Comente só invariantes não óbvias
  (timeouts, single-flight, debounce, guardas de socket).
- IDs de comando são o nome do arquivo; `commands` são aliases.
- Estado persistido é JSON puro (sem classes), para sobreviver ao round-trip
  do arquivo de texto.
- Segredos só em variáveis de ambiente. Nunca commitar `.env`.

## Armadilhas conhecidas

- **Não** usar `fs` para estado: o disco do Render é temporário.
- **Não** usar `useMultiFileAuthState`: a sessão sumiria a cada deploy.
- Um `creds.update` só acontece depois do pareamento/uso; por isso o flush de
  credenciais também é forçado ao abrir conexão.
- `GET /api/files/...` inexistente devolve 404 — é o caso normal de documento
  novo e **não** deve marcar o armazenamento como com erro.
- O QR do WhatsApp só existe enquanto o processo está de pé. Se o Render
  dormir, um novo QR é gerado no próximo boot.
- O plano free hiberna sem tráfego HTTP: o cron externo em `/on` é o que
  mantém o bot 24/7.

## Testes

- `test/fake-api.js` emula login, pastas e arquivos (incluindo PUT 404 e
  expiração de token). Os testes de armazenamento usam HTTP real contra ele.
- `test/remote-auth-state.test.js` usa um storage em memória injetado.
- `test/web.test.js` sobe o app real em porta efêmera e valida login, cookie,
  status, configurações, logs, `/on` e validação de entrada.
- Ao criar um comando novo, `test/commands.test.js` já cobre o carregamento e
  a unicidade dos aliases.

## Comandos, permissões e instância

- **Identidade é por número, não por JID.** Em grupos com LID o mesmo
  participante aparece como `@lid`, `@s.whatsapp.net` ou em `phoneNumber`.
  `findParticipant()` compara todos os campos por número; comparar só `id`
  fazia o dono e o admin não serem reconhecidos ("exige ser administrador").
- **Dono por LID:** quando o dono fala com os dois formatos, `learnOwnerLids()`
  guarda o LID em `ownerLids` para as próximas mensagens.
- **Uma instância só:** `utils/instance.js` grava `instance.json` com heartbeat
  de 30s (stale em 90s) e libera a trava no shutdown gracioso. Sem isso, a
  instância antiga de um deploy continua conectada e cada comando é executado
  duas vezes.
- **Dedupe de mensagem:** `alreadyHandled()` descarta o mesmo `key.id` vindo de
  dois sockets ou de `notify` + `append`.
- **Menu:** as listas saem do registro (`commandSections`) e omitem comandos de
  navegação (`menu`, `menumemb`, `menuadm`, `menudono`), sem seção de atalhos.
  O menu principal é compacto; submenus compartilham moldura e agrupam comandos
  com uso e descrição.

## Menu e recursos (porta do bot de referência)

- **Menu:** `utils/menu.js` monta caixas `╭━━━〔 título 〕 / ┃ ⤷ item / ╰━━━━`. O menu
  principal (`.menu`) mostra **todas** as categorias (`allSections`), sem caixa de
  atalhos; `menumemb`, `menuadm` e `menudono` mostram só o seu escopo. Se houver
  imagem `menu` salva, o menu vai como imagem + legenda.
- **Estatísticas:** `utils/stats.js` grava `stats/commands.json` (total, por comando,
  por usuário). Alimenta `.topcmd` e `.perfil`.
- **Grupo (documento):** `rules[]`, `antidelete`, `antiflood`, `floodLimit`,
  `floodSeconds`. O anti-apagar guarda as últimas 300 mensagens em memória
  (`handler.rememberMessage`) e reenvia no `protocolMessage` REVOKE; o anti-flood
  apaga e avisa no máximo a cada 30s.
- **Imagens:** `utils/images.js` (menu/welcome/leave) e `utils/group-images.js`
  (por grupo). Comandos `.imagem menu|boasvindas|saida`, `.fotomenu`,
  `.welcomeimage`, `.leaveimage`; o painel também envia e remove.

## Ligar/desligar e carregamento

- **`.botoff` / `.boton`** gravam `settings.botEnabled`. Desligado, `handler.handleMessage`
  para antes dos comandos para quem não é dono (moderação de grupo continua).
  O painel também tem o checkbox "Bot ligado".
- **Registro de comandos**: `commands.getRegistry()` é memoizado e aquecido no
  `boot()`; os arquivos são importados em paralelo (`Promise.all`). Sem isso a
  primeira mensagem depois de conectar esperava todos os imports em série.

## Log do carregamento

`loadCommands` anuncia `Carregando comandos... (N arquivos)` e imprime uma barra a
cada 10% (`[####....] 21/64 | 33%`) via `utils/progress.js` (`progressBar`,
`createProgressReporter`), terminando em `Comandos carregados: N (X com erro)`.

## Comandos de entrada/saída, dono e figurinha com áudio

- **Boas-vindas/saída**: `bvon`, `bvoff`, `bvtexto [texto]`, `saidaon`, `saidaoff`,
  `saidatexto [texto]` (lógica em `utils/greetings.js`; chaves `welcome`/`leave`
  e `welcomeText`/`leaveText` do documento do grupo). `.welcome` continua.
- **`setdono [nome]`**: muda `settings.ownerName` (o "By ..." do menu). Antes
  `setdono` era apelido de `addowner`; o alias foi movido.
- **`figu`** (`fig`, `s`, `sticker`, `figurinha`, `roubar`): figurinha única que se
  adapta à mídia — foto vira estática, vídeo vira animada, vídeo **com** áudio vira
  figurinha com som, áudio avulso usa a figurinha fixa com som. `figu-semsom`
  (`figusemsom`, `figsemsom`) força a versão silenciosa de um vídeo com som. O
  Baileys não tem os campos de figurinha com som, então `patchProto()` acrescenta
  `audioMessage` (tag 210) ao `StickerMessage` e `audioStickerMessage` (1074) ao
  `Message` e o envio usa `socket.relayMessage`. O patch é idempotente e coberto
  por teste.
- **Categorias do menu** agora curtas e em caixa de título: `Gerenciamento / Membros`,
  `Moderação / Punições`, `Entrada e saída / Imagens` etc.
- **`revelar`**: além do cache em memória, `utils/view-once-store.js` guarda o
  descritivo da mídia (url, directPath, mediaKey em base64) em `viewonce.json`,
  então o comando funciona depois de restart/deploy enquanto a URL valer (12 h).

## Trava de instância e menu principal

- `utils/instance.js`: heartbeat de **10s** e trava considerada morta após **40s**
  (`STALE_MS`). O boot tenta de novo a cada **5s** e loga o aviso uma vez só.
  Assim, depois de um deploy/hibernate o bot conecta em ~40s no pior caso, em vez
  de ~90s. `releaseInstance()` no SIGTERM libera a trava na hora.
- `renderMainMenu` não tem linha em branco entre o cabeçalho e a caixa dos menus.

## Sessão: 500 é retentado antes de apagar credenciais

- O Baileys usa `badSession` (500) como **código genérico** para qualquer
  `stream:error` que ele não reconhece (`CODE_MAP[reason] || badSession`).
  Por isso `shouldRetryBadSession()` reconecta 2x (10s) antes de invalidar;
  só a terceira queda seguida apaga a sessão e pede novo pareamento.
- `logout()` não espera mais a limpeza do armazenamento: o painel responde na
  hora (antes estourava 502) e `getAuth()` aguarda `sessionClear` antes de parear.
- `storage.request` repete **GET, PUT e DELETE** uma vez em caso de tempo
  esgotado (antes só GET). Isso segura a trava da instância e o creds.json.
- `instance.writeLock` repete a gravação uma vez, e `claimInstance` confirma a
  posse 2s depois de escrever (evita duas conexões quando a instância antiga
  só estava lenta).

## Sistema de salas (v$ync / Cupula API)

- Cliente: `src/utils/cupula.js` (`X-API-Key`, `Idempotency-Key`, timeouts, erros 400/401/402/403/404/409/429/502/503 com `Retry-After`). `startRoom` usa 100s de timeout.
- Chave, grupo de logs e `autoStartMin` vivem em `settings.js` (`cupulaApiKey`, `cupulaLogGroup`, `cupulaAutoStartMin`, 1..30). Não há `.env` novo; a chave é gravada na API de armazenamento, então sobrevive a deploy.
- Persistência: `src/rooms.js` (`salas.json`) guarda `roomId`, `sessionId`, senha, modo, criador, grupo, estado, jogadores e `loggedEvents`. `sessionId` nunca aparece em mensagem pública.
- Monitor: `src/rooms-monitor.js` consulta `/players` a cada 5s por sala, compara UIDs, avisa o grupo de origem e o grupo de logs; loadout `pending` espera até 3 consultas. Estado é checado a cada ~30s; ao fechar, busca e registra o resultado uma vez.
- Comandos: `menusalas`, `sala`, `go`, `statussala`, `jogadores`, `kick`, `resultado`, `encerrar` (categoria `Salas` do admin) e `saldosalas`, `ffapikey`, `setlogsalas` (categoria `Salas` do dono).
- `ffapikey` só funciona no privado do dono e valida a chave em `/api/account` antes de substituir a antiga.
- Mensagens: `src/utils/salas-messages.js` (caixas `v$ync`); logs: `src/utils/salas-log.js` (falha de log nunca derruba a operação).
- Placar: `src/utils/salas-result.js` (`unwrapResult` aceita `{data}/{result}` aninhado,
  `normalizePlayer` cobre os apelidos de campo — `damage_dealt`, `total_wins`,
  `matches_played`, `team_id`, `slot_id` —, `normalizeResult` resolve MVP por uid/nome
  ou pelo maior placar isolado e deduz o time vencedor por `winner_team` ou pelas
  linhas com `result: win`/`placement: 1`). `resultIsReady` decide se já dá para mostrar.
- Estatística ausente fica `null` e a linha **não aparece**: mostrar `Dano: 0` quando a
  API não manda nada parecia bug.
- Time/slot vêm 0 enquanto a partida não começa; o cartão mostra `Aguardando` e o
  monitor regrava os jogadores quando o estado vira `started`.
- Fim de sala: o monitor desmarca a sala, busca o resultado em segundo plano
  (`RESULT_TRIES` 8 × 15s) e **posta o placar no grupo de origem**, além do log.
- `.go` e `.resultado` aceitam o ID por argumento **ou** pela mensagem marcada
  (`roomIdFromText` lê `ID:`/`Sala:` do cartão SALA CRIADA / NOVO JOGADOR; `UID:`
  não confunde).
- Estado: `roomStateOf()` (`src/rooms.js`) desembrulha `{data:{room:{status}}}` e
  traduz sinônimos (`finished|ended|completed|released` → `closed`,
  `running|in_progress` → `started`). Valor desconhecido devolve `null` — nunca
  grava lixo no `state`. Sem isso o monitor não via a sala fechar.
- Sala viva: `getTrackedRoom()` (monitor) + `findRoomWithFallback()`
  (`salas-helpers`) usam a cópia em memória quando a leitura do storage falha —
  `.go` não dá mais "sala não encontrada" com a sala rodando.
- Fechamento: além do `state`, `checkFinishedResult()` (a cada ~30s) encerra pelo
  placar quando a API libera `/result` com `finished` sem marcar `closed`.
  `.encerrar` também chama `captureResult()` — fechar na mão não engole o placar.
- `.go` loga `iniciando sala X (session …, estado …)` e a falha da API
  (`go: falha ao iniciar … (status)`) para diagnóstico no painel.

## figu (foto, vídeo e áudio)

- Um comando só: `stickerPlan({ kind, forceSilent, hasAudio })` decide entre
  `static` (foto), `video-silent`, `video-sound`, `audio` e `forward` (figurinha
  marcada). `hasAudioStream()` do `utils/video-sticker.js` pergunta ao ffmpeg se o
  vídeo tem faixa de áudio, então vídeo mudo não sai como "com som".
- A mídia é procurada **na própria mensagem** (foto/vídeo com o comando na legenda,
  nota de vídeo, vídeo enviado como documento, áudio) e também na marcada.
- Alias: `figu`, `fig`, `s`, `sticker`, `figurinha`, `roubar`. Sem som:
  `figu-semsom`, `figusemsom`, `figu_semsom`, `figsemsom`, `figusem`.
- O código de envio (proto cru, upload, fallback separado) fica em
  `src/utils/sticker-audio.js`; os comandos só chamam `runSticker()`.
- `src/utils/video-sticker.js` resolve o ffmpeg em `FFMPEG_PATH` → `ffmpeg-static` →
  `PATH` → `/usr/bin` → `/usr/local/bin` e expõe `ffmpegInfo()` (usado no
  diagnóstico do painel). Se o binário não existir, o erro diz isso em vez de
  estourar um ENOENT genérico.
- Sobe webp animado + ogg/opus com `prepareWAMessageMedia` e envia o payload nativo
  (patch do encoder).
- Se o envio nativo falhar, manda figurinha e áudio **separados** e avisa o motivo
  no chat — o usuário nunca fica sem resposta.

## Trava de instância: leitura atrasada não tira a posse

- O host de armazenamento pode devolver uma cópia atrasada do `instance.json` logo
  após a gravação. Comparar só o `id` fazia o bot recusar a própria trava para
  sempre ("Outra instância ... último sinal há 1102s") e nunca conectar.
- `shouldYieldTo(lock, writtenAt)` só perde a posse para quem gravou **depois**
  do nosso write; leitura antiga (ou vazia) mantém a instância.
- Boot tenta a trava a cada 3s (era 5s).

## Figurinha com som (padrão do bhk-whatsapp-bot)

- `prepareWAMessageMedia` devolve uma `proto.Message` inteira (`{ stickerMessage }` /
  `{ audioMessage }`), não os campos soltos.
- O payload nativo é montado em bytes: `audioStickerMessage` (134) → `message` (1) →
  `stickerMessage` (26) → `audioMessage` (26). O `Message.encode` é parcheado para
  devolver os bytes crus de `{ __crudo }` (inclusive dentro de `deviceSentMessage`).
- Áudio da figurinha é **ogg/opus** (`audio/ogg; codecs=opus`), não m4a.
- Sempre passe `seconds` e `ptt: false` para o Baileys não tentar medir/waveform.

## Anti-link / anti-flood / anti-apagar

- `src/utils/moderation.js` concentra `LINK_PATTERN`, `hasBlockedLink`, `hasMedia`
  e `deletedPlan`. O anti-apagar guarda a mensagem inteira e **encaminha** mídia.
- Admin do grupo e dono passam direto pelas regras; se o bot não for admin, ele
  avisa uma vez a cada 10 min em vez de falhar em silêncio.

## Imagens por menu

- `IMAGE_KINDS`: `menu`, `menumemb`, `menuadm`, `menudono`, `menusalas`, `welcome`, `leave`.
- `.fotomenu [menu|membros|admin|dono|salas]` (marcando a imagem) e `.fotomenu off <tipo>`.
- Todo menu usa `sendMenu()` (`src/utils/menu-send.js`), que manda a imagem do seu tipo.

## Salas: padrões

- `auto_start_min` padrão **5** (migração em `settings.js` via `cupulaAutoStartMigrated`).
- Nome da sala enviado à API: `By <botName> Team`.
- Menus usam comando em `*_negrito itálico_*`.

## Sessão do WhatsApp (não pedir QR a cada deploy)

- `createRemoteAuthState.flush()` **nunca** pode ter o `finally` dentro do corpo
  assíncrono: com nada sujo o corpo termina antes da atribuição e `flushing` fica
  preso numa promise já resolvida — todo flush seguinte vira no-op e nada mais é
  gravado. O `finally` fica na promise externa (`run.finally(...)`).
- `saveCreds()` agenda com atraso 0 (SIGKILL do Render não espera o debounce);
  chaves continuam agrupadas em 700 ms.
- `flushNow()` repete até `credsDirty`/`dirty` zerarem (gravação em curso não
  inclui o que ficou sujo depois que começou).
- `auth.verify()` relê `auth/creds.json` da API e o painel mostra "Sessão na API";
  o log `Sessão gravada na API (...)` confirma que a sessão sobrevive ao restart.
- Só a instância com a trava (`isInstanceOwner()`) pode apagar a sessão
  compartilhada em 401/403; instância sem a trava apenas encerra a conexão.
- 440 (conexão substituída) sem a trava: para de reconectar em vez de brigar.


## Painel (/painel)

- Uma chamada só alimenta a tela: `GET /api/overview` devolve status (+ série
  `hourly` de 12h), configurações, imagens, `owners`, `groups` e `diagnostics`.
  `/api/status` continua existindo para os testes e integrações antigas.
- `src/web/overview.js`: donos saem das settings (o primeiro é o principal); grupos
  vêm de `groupFetchAllParticipating()` com cache de 60s (`?groups=1` força) e
  informam membros, admins, se o bot é admin e a idade do grupo; o diagnóstico traz
  node, memória, ffmpeg, comandos carregados, sessão, trava de instância e storage.
- Ferramentas: `POST /api/tools/restart` (reinicia sem perder a sessão),
  `/api/tools/reload` (relê os comandos do disco com cache-busting),
  `/api/tools/groups/refresh`, `/api/tools/groups/leave` e o teste de storage.
- Visual: sidebar fixa (colapsável no desktop, drawer no mobile), KPI cards,
  gráfico de mensagens por hora, tabelas de donos/grupos e logs ao vivo. O
  `panel.js` é tolerante a ids ausentes (`applyStatus` envolve tudo em try/catch)
  e `test/panel-script.test.js` roda o arquivo num DOM falso para pegar
  `ReferenceError`/`TypeError` antes do navegador.

## Tema claro/escuro e chat de mensagens

- Tema: o `<head>` do painel e do login aplica `data-theme` em `<html>` antes do
  CSS (evita flash), lendo `localStorage['wabot-theme']` e, sem valor salvo, o
  `prefers-color-scheme`. O botão `#theme-toggle` na sidebar só troca o atributo e
  grava a escolha; as cores vêm de variáveis CSS (`--panel`, `--text`, `--field`,
  `--wa-*`), com o bloco `[data-theme=dark]` sobrescrevendo tudo.
- Chat do painel: `GET /api/messages?limit=10` devolve o buffer `recentMessages()`
  do `runtime.js` (10 últimos, em memória). Entradas são registradas em
  `handler.js` (`noteRecentMessage` logo após `countMessage('in')`) e saídas no
  wrapper de `sock.sendMessage` em `connection.js` (`trackSentMessages`), por isso
  vale para menus, auto-respostas e comandos.
- A bolha mostra chat + autor (em conversa individual mostra só o nome), tipo de
  mídia (`contentKind` de `utils/message.js`), hora e tique duplo nas enviadas.
  Mensagens seguidas do mesmo autor não repetem o nome (`wa-row cont`).
- Buffer é volátil de propósito: o Render não tem disco, e a API de storage não é
  usada para isso (só settings/imagens/sessão).

## Reação automática em comando demorado

- Só comando com `slow: true` no módulo reage: **⏱️** antes de executar e, no fim,
  **✅** deu certo, **❌** não conseguiu entregar e **⚠️** exceção, falta de
  permissão ou entrega parcial. Comando rápido (`.menu`, `.ping`) não reage nada —
  reação em tudo virava ruído. A flag chega ao registry em `toEntry()`
  (`src/commands.js`).
- Quem responde erro **sem lançar exceção** (ex.: `.figu` sem mídia) precisa usar
  `context.fail(texto)`; entrega parcial usa `context.warn(texto)`. O `buildContext`
  guarda isso em `context.result` e o dispatch escolhe a reação final. `reply`
  puro continua valendo como sucesso.
- Demorados hoje: `figu`, `figu-semsom`, `flipsticker`, `smeme`, `toimage`,
  `revelar`, `setgrouppic`, `welcomeimage`, `leaveimage`, `fotomenu` (todos
  convertem, baixam ou sobem mídia). Comando novo de mídia deve nascer com
  `slow: true`.
- O WhatsApp mantém uma reação por pessoa/mensagem, então o ⏱️ é trocado pelo
  ✅/⚠️ sem precisar remover.
- `safeReact()` engole falha de reação (mensagem apagada, chat restrito): enfeite
  nunca derruba comando. `context.react` vem do `buildContext` em `handler.js`.

## Figurinha de vídeo: rapidez e caixa de progresso

- `probeMedia()` (`src/utils/video-sticker.js`) lê duração e faixa de áudio numa
  passada só: o ffmpeg sem saída (`-i arquivo`) imprime o cabeçalho e sai.
  Antes `hasAudioStream` e `mediaDuration` rodavam `-f null -` duas vezes, e cada
  uma decodificava o vídeo inteiro — era o grosso da demora.
- `toStickerWebp` não tenta mais lossless (10s sempre estoura 1 MB): a primeira
  qualidade sai da duração (≤3s q75 fps12, ≤6s q60 fps10, resto q45 fps8) e só
  cai para as reservas se passar de 1 MB. `scale` usa `bicubic`, não `lanczos`.
- `startProgress()` (`src/utils/progress.js`) manda uma caixa e a **edita** com
  `{ text, edit: key }`. As edições entram em fila e só saem de 25% em 25%:
  passo 0 (baixando, com progresso real do download) → 25 (vídeo recebido, troca
  o título para "Criando Fig Com Áudio" quando tem som) → 50 (convertendo) → 75
  (enviando) → 100 (pronto). Falha edita a caixa para ❌; envio separado para ⚠️.
- Só vídeo ganha caixa; foto e figurinha pronta (forward) continuam sem nada.

## Menções em grupo com LID (o `@numero` cru na tela)

- O destaque depende do **formato que o grupo usa** (`groupMetadata.addressingMode`):
  grupo `lid` só destaca o LID, grupo `pn` só destaca o telefone. Usar o formato
  errado faz o WhatsApp imprimir o número cru — foi o que aconteceu duas vezes
  (`@46734310932510` num grupo PN e `@554792549356` num grupo LID).
- `src/utils/mentions.js`: `mentionJidsFor(metadata, x)` põe na frente o JID do
  formato do grupo e mantém o outro como reserva; `mentionOf()` devolve
  `{ jid, jids, number, text }`; `mentionJid()` (sem metadata) prefere o telefone;
  `findGroupParticipant()` acha pelo LID ou pelo telefone. JID sem `@` ganha
  `@s.whatsapp.net`, porque `mentionedJid` exige o JID completo.
- `resolveTarget()` devolve `mention`/`mentionNumber`/`mentions`: `jid` continua
  sendo o identificador cru (o que vai em `groupParticipantsUpdate`) e `mentions`
  leva os dois lados para o WhatsApp achar. `resolveSender()` expõe o mesmo par
  para o autor da mensagem.
- Boas-vindas/saída e o aviso de mensagem apagada também consultam a metadata do
  grupo para escolher o formato.
- Comandos corrigidos: `sorteio`, `tagall`, `hidetag`, `warns`, `warn`, `unwarn`,
  `ban`, `promote`, `demote`, `mute`, `unmute`, `perfil`, as boas-vindas/saída e o
  aviso de mensagem apagada (antidelete).
