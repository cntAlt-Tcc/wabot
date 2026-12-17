# v$ync Data API v2.0

Documentacao completa da API de dados da v$ync Data Center: contas, sessoes, tokens, arquivos, pastas, upload, download, busca e arvore de armazenamento.

## URLs

- Base da API: `https://vsync-datacenter.onrender.com/api`
- Documentacao web: https://vsync-datacenter.onrender.com/api/data/docs
- Swagger UI: https://vsync-datacenter.onrender.com/api/data/api-docs
- OpenAPI 3.0: https://vsync-datacenter.onrender.com/api/data/api-docs/swagger.json
- Health check: https://vsync-datacenter.onrender.com/health
- Baixar este documento: https://vsync-datacenter.onrender.com/api/data/docs/download

## Visao geral

A Data API usa JSON sobre HTTPS. Cada conta tem um identificador `usr_...`, uma cota de armazenamento e um namespace isolado de arquivos e pastas.

Rotas protegidas aceitam dois tipos de credencial no cabecalho `Authorization`:

| Credencial | Origem | Uso | Validade |
| --- | --- | --- | --- |
| Sessao JWT | `POST /api/auth/register` ou `POST /api/auth/login` | Operacoes de conta e sessoes de curta duracao | 7 dias por padrao, renovavel em `POST /api/auth/refresh` |
| Token de API | `POST /api/account/tokens` | Projetos, bots, servidores e automacoes | Ate ser revogado |

```http
Authorization: Bearer vs_live_SEU_TOKEN
Accept: application/json
```

O token `vs_live_...` aparece uma unica vez, na criacao. O servidor guarda apenas o hash SHA-256.

## Envelope de resposta

Sucesso:

```json
{
  "success": true,
  "data": { "exemplo": true },
  "error": null,
  "timestamp": "2026-12-07T18:00:00.000Z"
}
```

Erro:

```json
{
  "success": false,
  "data": null,
  "error": {
    "code": "invalid_credentials",
    "message": "Credenciais invalidas.",
    "details": null
  },
  "timestamp": "2026-12-07T18:00:00.000Z"
}
```

## Limites

| Limite | Padrao | Comportamento |
| --- | --- | --- |
| Requisicoes por IP | 300 por minuto | `429 rate_limited` |
| Tentativas de login/registro | 30 por 15 minutos | `429 rate_limited` |
| Cota por conta | Plano da conta | `413 quota_exceeded` |
| Upload por requisicao | Plano da conta (maximo global de 100 MiB) | `413 file_too_large` |
| Chunk interno | 45 MiB | Transparente |
| Tokens por conta | Plano da conta | `400 token_limit_reached` |

As respostas incluem `RateLimit-Limit`, `RateLimit-Remaining` e `RateLimit-Reset`.

## Autenticacao

### POST /api/auth/register

Cria uma conta e retorna uma sessao JWT.

Corpo:

```json
{
  "username": "raro",
  "email": "raro@vsync.team",
  "password": "senhaSegura123"
}
```

Exemplo:

```bash
curl -X POST "https://vsync-datacenter.onrender.com/api/auth/register" \
  -H "Content-Type: application/json" \
  -d '{"username":"raro","email":"raro@vsync.team","password":"senhaSegura123"}'
```

Resposta `201`:

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "usr_...",
      "username": "raro",
      "email": "raro@vsync.team",
      "plan": "free",
      "role": "user",
      "status": "active"
    },
    "token": "eyJhbGciOi...",
    "tokenType": "Bearer",
    "expiresIn": "7d"
  },
  "error": null
}
```

### POST /api/auth/login

Autentica por e-mail ou nome de usuario.

Corpo:

```json
{
  "login": "raro@vsync.team",
  "password": "senhaSegura123"
}
```

Aceita tambem `email` ou `username` no lugar de `login`.

```bash
curl -X POST "https://vsync-datacenter.onrender.com/api/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"login":"raro@vsync.team","password":"senhaSegura123"}'
```

### POST /api/auth/refresh

Renova uma sessao JWT ainda valida.

```bash
curl -X POST "https://vsync-datacenter.onrender.com/api/auth/refresh" \
  -H "Authorization: Bearer eyJhbGciOi..."
```

Resposta:

```json
{
  "success": true,
  "data": {
    "token": "eyJhbGciOi...",
    "tokenType": "Bearer",
    "expiresIn": "7d"
  },
  "error": null
}
```

### GET /api/auth/me

Retorna a conta autenticada e o tipo de credencial usada.

```bash
curl "https://vsync-datacenter.onrender.com/api/auth/me" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN"
```

### POST /api/auth/logout

A sessao e stateless. Esta rota apenas confirma que o cliente deve descartar o token.

## Conta

Todas as rotas desta secao exigem `Authorization`.

### GET /api/account

Resumo da conta, uso de armazenamento, quantidade de tokens e servicos.

### GET /api/account/status

Retorna conta, uso, tokens, servicos, limites e arquivos recentes.

```bash
curl "https://vsync-datacenter.onrender.com/api/account/status" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN"
```

Resposta resumida:

```json
{
  "success": true,
  "data": {
    "account": {
      "id": "usr_...",
      "username": "raro",
      "plan": "free",
      "quotaBytes": 1073741824
    },
    "storage": {
      "usedBytes": 20480,
      "quotaBytes": 1073741824,
      "availableBytes": 1073721344,
      "percent": 0.01,
      "fileCount": 3,
      "folderCount": 2
    },
    "tokens": { "count": 1, "max": 10 },
    "limits": {
      "maxUploadBytes": 104857600,
      "chunkSize": 47185920,
      "maxTokensPerAccount": 10
    }
  },
  "error": null
}
```

### GET /api/account/usage

Retorna somente o uso de armazenamento.

### GET /api/account/tokens

Lista os tokens de API da conta, sem revelar o segredo.

```json
{
  "success": true,
  "data": {
    "tokens": [
      {
        "id": "tok_9f8e7d6c5b4a",
        "name": "bot-discord",
        "prefix": "vs_live_1a2b3c4d...",
        "createdAt": "2026-12-07T18:00:00.000Z",
        "lastUsedAt": null
      }
    ],
    "max": 10
  },
  "error": null
}
```

### POST /api/account/tokens

Cria um token de API. O valor completo so aparece nesta resposta.

```bash
curl -X POST "https://vsync-datacenter.onrender.com/api/account/tokens" \
  -H "Authorization: Bearer eyJhbGciOi..." \
  -H "Content-Type: application/json" \
  -d '{"name":"bot-discord"}'
```

Resposta `201`:

```json
{
  "success": true,
  "data": {
    "token": "vs_live_...",
    "tokenInfo": {
      "id": "tok_...",
      "name": "bot-discord",
      "prefix": "vs_live_...",
      "createdAt": "2026-12-07T18:00:00.000Z"
    },
    "warning": "Copie o token agora. Por seguranca, ele nao sera exibido novamente."
  },
  "error": null
}
```

### DELETE /api/account/tokens/{tokenId}

Revoga um token.

```bash
curl -X DELETE "https://vsync-datacenter.onrender.com/api/account/tokens/tok_9f8e7d6c5b4a" \
  -H "Authorization: Bearer eyJhbGciOi..."
```

### PATCH /api/account/password

Troca a senha da conta. Exige a senha atual.

```json
{
  "currentPassword": "senhaAtual123",
  "newPassword": "senhaNova456"
}
```

## Armazenamento

Todos os caminhos sao absolutos e comecam com `/`. A raiz da conta e `/`. O caminho `..` e proibido. Uma conta nunca enxerga arquivos, pastas, uso ou tokens de outra.

### POST /api/storage/files

Cria um arquivo de texto ou JSON.

Corpo com texto:

```json
{
  "path": "/projetos/config.txt",
  "content": "conteudo do arquivo"
}
```

Corpo com JSON:

```json
{
  "path": "/projetos/config.json",
  "json": {
    "tema": "escuro",
    "versao": 2
  }
}
```

### GET /api/storage/files/{caminho}

Le o conteudo de um arquivo de texto.

```bash
curl "https://vsync-datacenter.onrender.com/api/storage/files/projetos/config.json" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN"
```

### GET /api/storage/files/{caminho}/info

Retorna apenas os metadados do arquivo.

### PUT /api/storage/files/{caminho}

Atualiza um arquivo de texto ou JSON.

```json
{
  "content": "novo conteudo"
}
```

### DELETE /api/storage/files/{caminho}

Exclui um arquivo.

### POST /api/storage/files/move

Move ou renomeia um arquivo ou pasta.

```json
{
  "source": "/projetos/config.json",
  "destination": "/backup/config.json"
}
```

### POST /api/storage/files/copy

Copia um arquivo ou pasta.

```json
{
  "source": "/projetos/config.json",
  "destination": "/backup/config.json"
}
```

### POST /api/storage/folders

Cria uma pasta.

```json
{
  "path": "/projetos"
}
```

### GET /api/storage/folders/{caminho}

Lista o conteudo de uma pasta. Use `/api/storage/folders` para listar a raiz.

### DELETE /api/storage/folders/{caminho}

Exclui uma pasta e seu conteudo.

### GET /api/storage/tree

Retorna todas as pastas e arquivos da conta em uma unica chamada.

### GET /api/storage/search?q={termo}

Busca arquivos e pastas por nome ou caminho.

```bash
curl "https://vsync-datacenter.onrender.com/api/storage/search?q=config" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN"
```

### POST /api/storage/upload

Envia um arquivo binario via `multipart/form-data`.

Campos:

| Campo | Obrigatorio | Descricao |
| --- | --- | --- |
| `file` | Sim | Arquivo enviado. |
| `path` | Nao | Caminho de destino. Se terminar em `/`, o nome original e usado. Padrao: `/{nome-original}`. |

```bash
curl -X POST "https://vsync-datacenter.onrender.com/api/storage/upload" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN" \
  -F "file=@foto.png" \
  -F "path=/imagens/foto.png"
```

### GET /api/storage/download/{caminho}

Baixa o conteudo reconstruido do arquivo.

```bash
curl -L "https://vsync-datacenter.onrender.com/api/storage/download/imagens/foto.png" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN" \
  -o foto.png
```

### Rotas legadas

As rotas de armazenamento tambem estao disponiveis sem o prefixo `/storage`:

- `POST /api/files`
- `GET|PUT|DELETE /api/files/{caminho}`
- `POST /api/files/move`
- `POST /api/files/copy`
- `POST|GET|DELETE /api/folders`
- `GET /api/tree`
- `GET /api/search`
- `POST /api/upload`
- `GET /api/download/{caminho}`

Prefira as rotas com `/api/storage` em projetos novos.

## Exemplos de codigo

### JavaScript

```js
const BASE_URL = "https://vsync-datacenter.onrender.com/api";
const TOKEN = "vs_live_SEU_TOKEN";

const response = await fetch(`${BASE_URL}/storage/files/projetos/config.json`, {
  headers: { Authorization: `Bearer ${TOKEN}` },
});

const payload = await response.json();
if (!payload.success) throw new Error(payload.error.message);
console.log(payload.data);
```

### Python

```python
import requests

BASE_URL = "https://vsync-datacenter.onrender.com/api"
TOKEN = "vs_live_SEU_TOKEN"

response = requests.get(
    f"{BASE_URL}/storage/tree",
    headers={"Authorization": f"Bearer {TOKEN}"},
    timeout=30,
)
response.raise_for_status()
print(response.json()["data"])
```

### cURL

```bash
curl "https://vsync-datacenter.onrender.com/api/storage/tree" \
  -H "Authorization: Bearer vs_live_SEU_TOKEN"
```

## Erros

| HTTP | Codigo | Quando acontece | O que fazer |
| --- | --- | --- | --- |
| 400 | `missing_fields` | Campo obrigatorio ausente. | Confira o corpo da requisicao. |
| 400 | `missing_path` | Caminho nao informado. | Envie `path`. |
| 400 | `missing_content` | Conteudo nao informado. | Envie `content` ou `json`. |
| 400 | `invalid_path` | Caminho invalido ou com `..`. | Use caminho absoluto dentro da conta. |
| 401 | `missing_token` | Cabecalho `Authorization` ausente. | Envie `Authorization: Bearer ...`. |
| 401 | `invalid_token_format` | Formato do cabecalho invalido. | Use `Bearer <token>`. |
| 401 | `invalid_session` | Sessao JWT expirada ou invalida. | Faca login novamente. |
| 401 | `invalid_api_token` | Token de API invalido ou revogado. | Gere outro token. |
| 401 | `invalid_credentials` | Login ou senha incorretos. | Confira as credenciais. |
| 403 | `account_suspended` | Conta suspensa. | Fale com o responsavel pela conta. |
| 404 | `not_found` | Arquivo, pasta ou conta nao encontrada. | Confira o caminho e a conta. |
| 409 | `account_exists` | E-mail ou usuario ja cadastrado. | Use outro e-mail ou faca login. |
| 409 | `already_exists` | Arquivo ou pasta ja existe. | Escolha outro caminho ou atualize o arquivo. |
| 413 | `file_too_large` | Upload acima do limite. | Reduza o arquivo ou aumente o limite do plano. |
| 413 | `quota_exceeded` | Cota da conta esgotada. | Exclua arquivos ou aumente a cota. |
| 429 | `rate_limited` | Muitas requisicoes. | Aguarde a janela renovar. |
| 500 | `internal_error` | Erro inesperado no servidor. | Tente novamente e informe o horario. |

## Observacoes

- Arquivos grandes sao divididos internamente em partes de ate 45 MiB e remontados no download.
- O uso de armazenamento e recalculado a cada escrita.
- A API responde `413 quota_exceeded` quando a conta ultrapassa a cota.
- A documentacao interativa esta em https://vsync-datacenter.onrender.com/api/data/api-docs.
- Este arquivo foi gerado com o dominio real da implantacao: https://vsync-datacenter.onrender.com.
