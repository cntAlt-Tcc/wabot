# WaBot

Bot de WhatsApp feito para rodar **de graça no Render** (plano free) e guardar **todo o estado na sua API de arquivos (apifile)** — porque o disco do Render é efêmero.

A ideia é a mesma do seu bot de Discord: um único processo Node que fica online 24/7, recebe um ping externo para não dormir, e grava tudo na pasta `/wabot` da API. Se o Render reiniciar, o bot volta conectado sozinho porque a sessão do WhatsApp está salva na API.

## O que tem

- **Painel em `/painel`** com senha:
  - status do bot (conexão, número, uptime, memória, mensagens, reconexões, keep-alive);
  - conectar número por **QR Code** ou **código de pareamento**;
  - logs ao vivo;
  - configurações: nome do bot, prefixo, **donos do bot**, modo self, marcar como lido;
  - desconectar / trocar de número.
- **Sessão do WhatsApp persistida na API** (`/wabot/auth/...`). O `useMultiFileAuthState` do Baileys não serve no Render porque o disco some a cada deploy.
- **Comandos por pasta** (`member`, `admin`, `owner`) com permissão automática.
- **Estado remoto** em JSON: configurações, grupos, AFK, logs e runtime.
- **Recursos nativos do WhatsApp**: administração de grupos, menções e mensagens de entrada/saída com imagens personalizadas.
- O menu principal mostra apenas identidade, horário, latência aproximada e navegação; os submenus descrevem os comandos por categoria.

## Como o estado é guardado

A API é HTTP (Telegram por baixo), então esperar cada leitura antes de responder estouraria o tempo do WhatsApp. Por isso:

- o estado fica **em memória** e é carregado no boot;
- as leituras vêm do cache; as escritas são aplicadas na memória na hora e gravadas em segundo plano, agrupadas;
- cada gravação é serializada e, se falhar, o documento continua "sujo" e é gravado de novo com backoff;
- no `SIGTERM` (redeploy do Render) tudo que está pendente é gravado antes de encerrar.

Layout na pasta `/wabot`:

| Caminho | Conteúdo |
| --- | --- |
| `auth/creds.json` | credenciais da sessão do WhatsApp |
| `auth/keys/<tipo>.json` | chaves Signal (uma por categoria) |
| `config.json` | nome do bot e do dono, prefixo, donos, modo self, marcar como lido |
| `groups/<id>.json` | anti-link, boas-vindas, silenciados, somente admins |
| `images/menu.json` | imagem usada no menu |
| `images/welcome.json` | imagem usada quando alguém entra em um grupo |
| `images/leave.json` | imagem usada quando alguém sai de um grupo |
| `afk.json` | membros ausentes |
| `runtime.json` | último start e status |
| `logs/bot.log` | últimas linhas de log |

## Deploy no Render (grátis)

1. **Crie o serviço**: New → Web Service → conecte este repositório.
   - Runtime: **Node**
   - Build: `npm install`
   - Start: `npm start`
   - Plan: **Free**
   - Health check path: `/on`

   Ou use o `render.yaml` (Blueprint) já incluído.

2. **Configure as variáveis** (Environment):

   | Variável | Obrigatória | O que é |
   | --- | --- | --- |
   | `CONFIG_STORAGE_USERNAME` | sim | usuário da sua API apifile |
   | `CONFIG_STORAGE_PASSWORD` | sim | senha da sua API apifile |
   | `CONFIG_PANEL_PASSWORD` | sim | senha do `/painel` (mín. 8 caracteres) |
   | `CONFIG_SESSION_SECRET` | recomendado | segredo do cookie de sessão |
   | `CONFIG_OWNER_NUMBER` | recomendado | seu número (DDI+DDD+número), dono inicial |
   | `CONFIG_STORAGE_API_URL` | não | padrão `https://apifile.netlify.app` |
   | `CONFIG_STORAGE_ROOT` | não | padrão `/wabot` |
   | `CONFIG_BOT_NAME` / `CONFIG_OWNER_NAME` / `CONFIG_PREFIX` | não | padrão `WaBot` / `Dono` / `/` |

3. **Conecte o número**: abra `https://SEU-SERVICO.onrender.com/painel`, entre com a senha e:
   - **QR Code**: WhatsApp → Dispositivos conectados → Conectar dispositivo → escaneie;
   - ou informe o número e use o **código de pareamento**.

4. **Impeça o Render de dormir**: o plano free hiberna após ~15 min sem acesso HTTP. Crie um monitor gratuito (cron-job.org, UptimeRobot, BetterStack) batendo em `https://SEU-SERVICO.onrender.com/on` a cada **5–10 minutos**.

   > Sem esse ping o processo é congelado, o WhatsApp cai e o bot fica offline. É o mesmo esquema do bot de Discord (`/on`).

5. **Defina o dono**: no painel, campo **Donos**, cole seu número (só dígitos). Você também pode mandar `/id` no WhatsApp para descobrir seu número e `/addowner` para autorizar outros.

## Comandos

Prefixo padrão `/` (mude no painel ou com `/setprefix`).

**Membro**
`/menu` `/ping` `/id` `/afk [motivo|off]` `/poll Pergunta | Opção 1 | Opção 2` `/warns [@membro]` `/sticker` (imagem/figurinha) `/figu_flip` (imagem/figurinha) `/toimage` (respondendo a figurinha) `/smeme texto de cima | texto de baixo` (respondendo a imagem) `/revelar` (respondendo a imagem, vídeo ou áudio de visualização única) `/fazer_qr <texto>`

**Administração (grupo, admin ou dono)**
`/antilink on|off` `/onlyadmin on|off` `/welcome on|off|set <texto>` `/autoreply on|off|list|add gatilho | resposta | remove gatilho` `/mute @membro` `/unmute @membro` `/ban @membro` `/add <número>` `/promote @membro` `/demote @membro` `/tagall [msg]` `/delete` (respondendo) `/groupinfo`

**Administração de grupo**
`/welcome saida on|off|set <texto>` `/fotobv` e `/fotosaiu` (envie ou responda a uma imagem) `/rmfotobv` e `/rmfotosaiu` `/link` `/resetlink` `/groupmode abrir|fechar` (também `/grupo`, `/abrir_time`, `/fechar_time`) `/warn @membro` `/unwarn @membro` `/setgroupname <nome>` `/setgroupdesc <descrição>` `/setgrouppic` (respondendo a uma imagem) `/hidetag [mensagem]`

**Dono**
`/setprefix <novo>` `/setname <nome>` `/imagem menu|boasvindas|saida` (respondendo a uma imagem) `/addowner <número|@membro>` `/delowner <número|@membro>` `/selfmode on|off` `/autoread on|off` `/block <número|@contato>` `/unblock <número|@contato>` `/grupos` `/stats` `/logs [n]` `/restart` `/logout`

No painel, em **Imagens do WhatsApp**, envie imagens JPEG, PNG ou WebP de até 2 MB para menu e como padrão global de boas-vindas/saída. As imagens ficam na API remota, não no disco efêmero da Render. Admins também podem configurar imagens específicas por grupo usando `/fotobv` e `/fotosaiu`; `/rmfotobv` e `/rmfotosaiu` removem a imagem específica e voltam ao padrão global. Ou seja, a personalização de cada grupo tem prioridade sobre o padrão do painel. A imagem de boas-vindas e a de saída só são enviadas quando a função correspondente está ativada por grupo. Mídia de visualização única não pode ser usada para figurinha ou configuração de imagens.

## Criar um comando novo

Crie um arquivo em `src/commands/<escopo>/nome.js`:

```js
export default {
  name: 'exemplo',
  description: 'O que ele faz',
  commands: ['exemplo', 'ex'],       // aliases
  usage: '{prefix}exemplo <args>',
  groupOnly: true,                    // opcional
  handle: async ({ reply, args, prefix, sender, isOwner, isAdmin, groupDoc, socket, jid }) => {
    await reply(`Olá, ${sender.phones[0] || sender.number}!`);
  }
};
```

A pasta define a permissão: `member` (todos), `admin` (admin do grupo ou dono), `owner` (só donos). O escopo é aplicado pelo roteador — não precisa checar dentro do comando.

Para persistir algo, use `src/utils/document.js`:

```js
import { createDocument } from '../utils/document.js';
const doc = createDocument('meu-arquivo.json', () => ({ total: 0 }));
await doc.update(state => { state.total += 1; });
```

Nunca leia/grave arquivo direto com `fs`: o disco do Render é temporário.

## Rodar localmente

```bash
cp .env.example .env
# preencha as credenciais da API e a senha do painel
npm install
npm start
```

Abra `http://localhost:3000/painel`.

## Testes

```bash
npm test
```

Os testes sobem uma **API apifile falsa** em memória (`test/fake-api.js`) e exercitam o cliente de armazenamento, o estado de autenticação remoto, o roteador de comandos, o carregamento dos comandos e as rotas do painel (login, status, configurações, logs, keep-alive).

## Se o armazenamento reclamar (erro 404)

Abra o painel e clique em **Testar armazenamento** no cartão *Armazenamento (apifile)*. Ele grava, lê de volta, compara e apaga um arquivo, mostrando o passo que falhou e a URL usada.

O cliente já se adapta sozinho às variações da API:

- tenta a URL do arquivo em três formas — `/api/files//wabot/x` (mantém a barra inicial no parâmetro), `/api/files/%2Fwabot%2Fx` e `/api/files/wabot/x` — e guarda qual funcionou;
- **depois de criar**, lê o arquivo de volta para confirmar que ele é alcançável; se não for, cria com o outro formato de `path`. Sem isso, criar funcionava e atualizar dava 404, porque a API guarda o path exatamente como recebeu;
- tenta criar arquivo/pasta nas rotas com e sem barra final;
- se a API recusar subpastas, passa a gravar tudo achatado em `/wabot` (`auth_creds.json`, `config.json`, ...), e a linha *Formato de URL* do painel mostra `layout plano`;
- a leitura aceita as duas formas de resposta: texto puro ou `data.content` (o formato que o bot do Discord usa com esta API); se o host devolver só metadados (`chunks`), o conteúdo é baixado por `/api/download/{path}`;
- a conferência depois de gravar é só diagnóstico: se ela não bater, o arquivo continua gravado e o painel mostra o aviso em `verifyError`.

Se o teste falhar em todos os passos, o problema é credencial ou permissão da API, não o bot: confira `CONFIG_STORAGE_USERNAME`, `CONFIG_STORAGE_PASSWORD` e se o usuário consegue criar arquivos em `/wabot` pelo site da apifile.

### Arquivo grande (erro 413)

A API limita o tamanho de cada arquivo. O `pre-key.json` do Baileys nasce com dezenas de KB e estourava esse limite, derrubando a sessão. O bot resolve sozinho:

1. mede o limite no boot (testando 1 KB, 2 KB, 4 KB... até a API recusar) e guarda o resultado em `/wabot/limits.json`;
2. a partir daí, todo documento maior que o limite é gravado em partes (`pre-key.json.part0`, `.part1`, ...) e o arquivo original vira um manifesto;
3. na leitura as partes são remontadas, então o Baileys nem percebe;
4. se a API recusar mesmo assim, o limite é reduzido pela metade e a gravação é refeita.

O painel mostra o limite medido na linha *Formato de URL* (ex.: `absoluta (%2F...) · pastas · ~3686B/arquivo`). Se aparecer `tempo esgotado`, aumente `CONFIG_STORAGE_TIMEOUT_MS` — 3000 ms é pouco para uma API que grava em outro serviço; use 15000.

## Limites e avisos

- **Render free hiberna**: use o ping em `/on`. Sem isso, não fica 24/7.
- **WhatsApp não é feito para bots**: usar número principal pode gerar banimento. Prefira um número dedicado.
- **Mensagens antigas são ignoradas**: ao reconectar, o bot descarta tudo que foi enviado antes da conexão atual (tolerância de 60s). Comando digitado antes de uma queda não é executado depois, o que evita responder em massa e reduz o risco de banimento.
- **Número bloqueado (403)**: o bot não fica reconectando em loop; ele para, mostra o aviso no painel e a sessão precisa ser trocada por outro número.
- **`/revelar`** funciona respondendo à mídia de visualização única ou enviando a mídia com `/revelar` na legenda. A mídia recebida fica em memória por 30 minutos, então revelar funciona mesmo que a citação venha sem o conteúdo.
- A primeira conexão depois de um deploy é mais lenta porque a API de arquivos pode estar hibernando; o cliente tem timeout e retry.
- Se você fizer logout pelo painel, a sessão salva é apagada — será preciso parear de novo.
