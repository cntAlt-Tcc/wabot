# WaBot

Bot de WhatsApp feito para rodar **de graça no Render** (plano free) e guardar **todo o estado na sua API de dados (v$ync Data API)** — porque o disco do Render é efêmero.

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
   | `CONFIG_STORAGE_TOKEN` | sim | token `vs_live_...` da v$ync Data API |
   | `CONFIG_PANEL_PASSWORD` | sim | senha do `/painel` (mín. 8 caracteres) |
   | `CONFIG_SESSION_SECRET` | recomendado | segredo do cookie de sessão |
   | `CONFIG_OWNER_NUMBER` | recomendado | seu número (DDI+DDD+número), dono inicial |
   | `CONFIG_STORAGE_API_URL` | não | padrão `https://vsync-datacenter.onrender.com` (o `/api` é adicionado sozinho) |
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

Os testes sobem uma **v$ync Data API falsa** em memória (`test/fake-api.js`) e exercitam o cliente de armazenamento, o estado de autenticação remoto, o roteador de comandos, o carregamento dos comandos e as rotas do painel (login, status, configurações, logs, keep-alive).

## Armazenamento (v$ync Data API)

O bot grava tudo em `https://vsync-datacenter.onrender.com` sob `/wabot` usando um
token `vs_live_...` (`CONFIG_STORAGE_TOKEN`). O token é criado uma vez em
`POST /api/account/tokens` (pelo painel da v$ync ou por curl) e **não pode ser
recuperado depois** — guarde-o no Render.

Abra o painel e clique em **Testar armazenamento**: ele grava, lê de volta,
compara, atualiza, apaga e consulta o limite do plano, mostrando o passo que
falhou.

Como o cliente fala com a API:

- toda resposta vem no envelope `{ success, data, error }`; erro traz
  `(status)` e o `code` na mensagem (`(401): invalid_api_token`);
- `PUT /api/storage/files/{path}` atualiza; 404 significa "não existe" e o
  cliente cria com `POST /api/storage/files` (se o POST disser que já existe,
  volta para o PUT);
- as pastas são criadas antes da primeira gravação (`POST /api/storage/folders`);
- leitura aceita `data.content`, `data` cru ou `data.json`; se o host devolver
  só metadados, o conteúdo é baixado por `/api/storage/download/{path}`;
- GET/PUT/DELETE/POST são repetidos uma vez em estouro de tempo (host hibernando);
- **não há fatiamento**: a API aceita até 100 MiB por arquivo (limite do plano,
  lido em `/api/account/status`), então `pre-key.json` e afins vão inteiros.

### Token inválido (401)

`invalid_api_token` significa token revogado ou digitado errado. Gere outro em
`POST /api/account/tokens` e atualize `CONFIG_STORAGE_TOKEN` no Render. Não existe
login nem senha: o token é a única credencial.

### Cota (413)

`quota_exceeded` = conta cheia; `file_too_large` = arquivo acima do plano. Apague
arquivos antigos (`GET /api/storage/tree` mostra tudo) ou aumente a cota.

## Limites e avisos

- **Render free hiberna**: use o ping em `/on`. Sem isso, não fica 24/7.
- **WhatsApp não é feito para bots**: usar número principal pode gerar banimento. Prefira um número dedicado.
- **Mensagens antigas são ignoradas**: ao reconectar, o bot descarta tudo que foi enviado antes da conexão atual (tolerância de 60s). Comando digitado antes de uma queda não é executado depois, o que evita responder em massa e reduz o risco de banimento.
- **Número bloqueado (403)**: o bot não fica reconectando em loop; ele para, mostra o aviso no painel e a sessão precisa ser trocada por outro número.
- **`/revelar`** funciona respondendo à mídia de visualização única ou enviando a mídia com `/revelar` na legenda. A mídia recebida fica em memória por 30 minutos, então revelar funciona mesmo que a citação venha sem o conteúdo.
- A primeira conexão depois de um deploy é mais lenta porque a API de arquivos pode estar hibernando; o cliente tem timeout e retry.
- Se você fizer logout pelo painel, a sessão salva é apagada — será preciso parear de novo.
