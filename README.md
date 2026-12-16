# Termos de Autorização – Compartilhamento de Dados (Scanntech)

Este sistema substitui o Clicksign no **Termo de Autorização para Compartilhamento de Dados (Varejo → Distribuidor e/ou Indústria)**.

- **Formulário público, um link por país** (sem login): `/br`, `/mx`, `/co`, `/uy`, `/ar`, `/pe`, `/cl`.
- **Indústrias e distribuidores do Odoo**, com sugestões enquanto a pessoa digita.
- **Assinatura eletrônica** com código por e-mail, aceite explícito e registro de evidências.
  - Gera um PDF no mesmo layout do termo do Clicksign, com página de "Registro de assinatura eletrônica".
  - O PDF recebe **selo digital PAdES** com o certificado da empresa.
- **E-mail final com o PDF anexo** para o signatário e para as cópias configuradas por país.
- **Painel interno** (`/admin`) com **SSO Scanntech** (OpenID Connect):
  - consulta, filtros e exportação CSV;
  - detalhes de cada termo, reenvio e revogação;
  - log de auditoria;
  - empresas, configurações das APIs, textos do termo e usuários.
- **Log de tudo**: cada passo do formulário e cada ação no painel ficam num log encadeado por hash.
  - O banco recusa alteração ou exclusão do log e de termos assinados.
- **Validação pública** (`/validar`): qualquer pessoa confere se um PDF é autêntico.

## Stack

| Parte | Tecnologia |
|---|---|
| Base | Next.js 15 (App Router), React 19, TypeScript |
| Banco | PostgreSQL 14+ via Prisma 6 |
| Login | Auth.js (next-auth v5) com OIDC: Microsoft Entra ID, Google Workspace, Keycloak… |
| PDF e selo | pdf-lib + @signpdf (PAdES `ETSI.CAdES.detached`) |
| E-mail | nodemailer (SMTP); sem SMTP, grava `.eml` em pasta para teste |

## Link de teste na Vercel (sem instalar nada)

1. Em https://vercel.com, entre com o GitHub e clique em **Add New → Project**. Importe este repositório e clique em **Deploy**.
   - A primeira tentativa falha avisando que falta o banco. Isso é esperado.
2. No projeto, abra **Storage → Create Database → Neon (Postgres)** e conecte ao projeto. O `DATABASE_URL` é preenchido sozinho.
3. Em **Settings → Environment Variables**, crie `APP_ENV` com o valor `teste`.
4. Em **Deployments**, clique em **⋯ → Redeploy**.

O próprio build cria as tabelas, os textos do termo e empresas de exemplo. Os links ficam assim:

- `https://<seu-projeto>.vercel.app/br`
- `https://<seu-projeto>.vercel.app/admin`

No **modo teste** (`APP_ENV=teste`):

- **Código de assinatura:** sem e-mail (SMTP) configurado, o código aparece na tela. Configurando o SMTP no painel, ele passa a ir por e-mail.
- **Painel:** entra-se sem SSO, com qualquer e-mail `@scanntech.com`, e o primeiro acesso já é de administrador.
- **Segredos:** se `APP_SECRET`/`AUTH_SECRET` não forem informados, são derivados do banco.

**Nunca use `APP_ENV=teste` em produção.**

## Rodar no seu computador (teste rápido)

Precisa de duas coisas instaladas:

1. **Node.js** (versão LTS): https://nodejs.org
2. **PostgreSQL** ligado. No Mac, o mais simples é o **Postgres.app** (https://postgresapp.com): instale, abra e clique em *Initialize*.

Depois, na pasta do projeto:

```bash
npm run local
```

Na primeira vez ele instala as dependências, cria o banco `termos` e os dados de exemplo (leva alguns minutos). Quando aparecer **Ready**, abra:

- Formulário: http://localhost:3000/br (ou `/mx`, `/co`, `/uy`, `/ar`, `/pe`, `/cl`)
- Painel: http://localhost:3000/admin, botão **Entrar sem SSO** com um e-mail `@scanntech.com` (o primeiro vira administrador)

Funciona em modo de teste: o código de confirmação aparece na tela e os e-mails (com o PDF) ficam na pasta `mail-outbox`. Para parar, `Ctrl+C`. Se o seu PostgreSQL tiver usuário e senha, ajuste a linha `DATABASE_URL` do arquivo `.env` que o comando cria.

## Rodando localmente

Para desenvolvimento:

```bash
cp .env.example .env
```

```bash
npm ci
```

```bash
npx prisma migrate deploy
```

```bash
SEED_DEMO=true npm run db:seed
```

```bash
npm run dev
```

O comando de seed cria a versão 1 do texto do termo para os 7 países. Com `SEED_DEMO=true`, também cria empresas de exemplo.

Para testar sem SSO, ponha `AUTH_DEV_LOGIN=true` e `ADMIN_EMAILS="voce@scanntech.com"` no `.env`. A tela de login passa a mostrar "Entrar sem SSO", que só aceita e-mails dos domínios permitidos.

Ou com Docker (banco + migrações + site):

```bash
docker compose up --build
```

O site fica em http://localhost:3000.

### Testes

```bash
npm run typecheck
```

```bash
npm test
```

O CI (`.github/workflows/ci.yml`) roda typecheck, testes, migrações, seed e build a cada push.

## Variáveis de ambiente

Os valores completos estão em `.env.example`.

| Variável | Para quê |
|---|---|
| `DATABASE_URL` | Conexão PostgreSQL |
| `APP_URL` | Endereço público (vai nos e-mails e no PDF) |
| `APP_SECRET` | Criptografa os segredos salvos no banco e assina tokens. **Nunca troque em produção**: os segredos salvos deixariam de abrir |
| `AUTH_SECRET` | Sessão do painel |
| `AUTH_OIDC_ISSUER` / `AUTH_OIDC_ID` / `AUTH_OIDC_SECRET` | SSO Scanntech |
| `ALLOWED_EMAIL_DOMAINS` | Domínios aceitos no painel (padrão `scanntech.com`) |
| `ADMIN_EMAILS` | Sempre administradores |
| `AUTH_DEV_LOGIN`, `APP_ENV` | Login de teste sem SSO. **Deixe desligado em produção** |
| `SMTP_*` | E-mail (também configurável no painel) |
| `MAIL_OUTBOX_DIR` | Pasta dos `.eml` quando não há SMTP. Use caminho absoluto: o servidor standalone muda de diretório |
| `CRON_SECRET` | Protege `GET /api/cron/odoo-sync` |

### SSO

Cadastre no provedor de identidade um app OIDC com redirect URI `https://<APP_URL>/api/auth/callback/sso`.

- **Entra ID**: o issuer é `https://login.microsoftonline.com/<tenant>/v2.0`.
- **Google**: o issuer é `https://accounts.google.com`.

O e-mail precisa vir no token.

Quem pode entrar:

- e-mails em `ADMIN_EMAILS` (sempre administradores);
- usuários cadastrados em **Usuários**, como Administrador ou Leitor.

Os demais veem "sem acesso".

### Odoo

O padrão é a **API REST Scanntech**: `GET <odoo>/rest_api/sc_industria` e `GET <odoo>/rest_api/sc_distribuidor`, com a chave no cabeçalho `X-API-KEY`. É a mesma API usada pelo app Liberação de Provedores.

Para ligar, um administrador vai em **Configurações → Odoo** e:

1. cola a chave;
2. clica em **Testar conexão**;
3. clica em **Sincronizar agora**.

Os campos **Países atendidos** e **Endpoints** são editáveis.

Também há suporte a JSON-2 e JSON-RPC do Odoo, com filtro por domínio.

### Rotina do Odoo

Na Vercel, o `vercel.json` já agenda uma execução diária (09:00 UTC). Basta criar a variável `CRON_SECRET` com qualquer valor longo: a Vercel a envia sozinha.

Em outro servidor, agende uma chamada (cron do servidor, Kubernetes CronJob etc.), por exemplo:

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<APP_URL>/api/cron/odoo-sync
```

Também dá para sincronizar na hora em **Indústrias e distribuidores**.

A busca do formulário usa a cópia local, o que a deixa rápida e independente do Odoo estar no ar.

## Configuração pelo painel (administrador)

**Configurações e APIs** tem cinco abas:

- **Odoo**:
  - endereço, banco e protocolo (JSON-2 no Odoo 19+, ou JSON-RPC);
  - chave de API;
  - modelo e campos;
  - filtro (domínio) de indústrias e de distribuidores, em que `{pais}` vira `BR`, `MX`…
  - Os filtros padrão são um **palpite** (`category_id.name = Industria/Distribuidor`). Ajuste para como o Odoo de vocês marca essas empresas.
- **E-mail**: SMTP e teste de envio.
- **Certificado digital**: envio do `.p12`/`.pfx` e da senha; o arquivo é validado e criptografado no banco.
- **Países**:
  - ativar ou desativar o link;
  - razão social e documento da Scanntech local, cidade e contato;
  - e-mails que recebem cópia do PDF.
- **Geral**: validade do link (dias).

Segredos nunca aparecem de volta na tela. Toda alteração vai para o log, com as chaves alteradas, nunca os valores.

**Textos do termo**:

- versões por país, com editor e pré-visualização;
- campos `{{...}}` validados.

O termo guarda o texto exato que a pessoa aceitou e o hash dele; trocar a versão não afeta termos já assinados.

## Validade jurídica: o que foi feito

O fluxo segue o que a lei e a jurisprudência pedem para assinatura eletrônica **avançada/simples com evidências**.

1. **Identificação e autenticação**:
   - nome, documento (CPF/CNPJ, RUT, CUIT, RUC, NIT, RFC… validados pelo dígito) e e-mail;
   - **código de 6 dígitos enviado ao e-mail**, válido por 10 min, com no máximo 5 tentativas.
2. **Manifestação de vontade inequívoca**:
   - revisão do texto completo;
   - duas caixas de aceite separadas: termo e privacidade;
   - botão "Assinar".
3. **Integridade**:
   - SHA-256 do texto aceito e do PDF;
   - **selo PAdES** com o certificado da Scanntech: qualquer alteração invalida a assinatura no Adobe/Acrobat;
   - validação pública em `/validar`.
4. **Trilha de auditoria**:
   - data/hora (UTC e local), IP, navegador e, se a pessoa permitir, geolocalização;
   - cada evento no log é encadeado por hash, ou seja, apagar ou mudar um evento quebra a cadeia (verificável em **Log de auditoria**);
   - triggers no PostgreSQL impedem UPDATE, DELETE e TRUNCATE no log e alterações em termos assinados.
5. **Entrega**: as duas partes recebem o PDF final por e-mail, e o envio fica registrado.

Base legal citada no PDF, por país:

| País | Base legal |
|---|---|
| BR | MP 2.200-2/2001 art. 10 §2º, Lei 14.063/2020, CC art. 219, LGPD |
| MX | Código de Comercio (arts. 89–114) e NOM-151 |
| CO | Ley 527/1999 |
| CL | Ley 19.799 |
| PE | Ley 27269 |
| AR | Ley 25.506 |
| UY | Ley 18.600 |

### Para ficar ainda mais forte (recomendado)

- [ ] **Certificado ICP-Brasil (e-CNPJ A1)** da Scanntech para o selo. No Brasil, isso torna o selo uma assinatura qualificada da Scanntech sobre o documento.
  - Hoje funciona com qualquer `.p12`; com certificado autoassinado, o Acrobat mostra "não confiável".
- [ ] **Carimbo do tempo** (ACT ICP-Brasil, RFC 3161) no selo.
- [ ] **México**: constancia de conservación **NOM-151** por um PSC autorizado (ex.: via API).
- [ ] Opcional: conferência do CPF/nome na Receita (Serpro Datavalid) e captcha no formulário.
- [ ] **Revisão jurídica** dos textos em espanhol. Estão marcados como *BORRADOR*; o texto em português é o mesmo do Clicksign.

### LGPD / privacidade

O log é *append-only* por desenho, porque é prova.

Para pedidos de eliminação, a base é o art. 16, I e II da LGPD: guarda para exercício regular de direitos e obrigação legal. Definam com o jurídico:

- o prazo de retenção;
- quem atende titulares.

## API para o Apps Scanntech (e outros sistemas)

Substitui a leitura que hoje é feita no Clicksign. No painel, em **API e integrações**, um administrador cria uma chave. Ela aparece uma única vez, pode ser limitada por país, tem validade e pode ser revogada. A API **só lê**.

```
Authorization: Bearer sct_...        (ou X-API-KEY: sct_...)

GET /api/v1/status                    confere a chave
GET /api/v1/termos                    lista paginada: ?pais=br&status=ASSINADO&documento=...&alteradoDesde=2026-01-01T00:00:00Z&limit=100&offset=0
GET /api/v1/termos/{id ou número}     um termo, com o texto aceito
GET /api/v1/termos/{id}/pdf           PDF assinado (cabeçalho X-Hash-SHA256)
```

Resposta da lista: `{ total, limit, offset, proximoOffset, dados: [ { id, numero, pais, status, varejo, compartilharEstoque, distribuidores, industrias, signatario, assinatura: { assinadoEm, hashFinal, urlPdf, urlValidacao }, revogacao, criadoEm, atualizadoEm } ] }`.
Para sincronizar, guarde o maior `atualizadoEm` recebido e consulte de novo com `alteradoDesde`.

**Avisos automáticos (webhooks), opcional:** quando um termo é assinado ou revogado, o sistema faz um POST com `{ evento, enviadoEm, termo }`. O cabeçalho `X-Scanntech-Assinatura: t=<unix>,v1=<hex>` traz `v1 = HMAC-SHA256(segredo, t + "." + corpo)`. Quem recebe deve conferir a assinatura e recusar envios com mais de 5 minutos.

## Segurança

Veja [SECURITY.md](SECURITY.md): controles implementados e checklist de infraestrutura para a TI.

## Checklist para o time do Uruguai (produção)

- [ ] PostgreSQL gerenciado com backup e ponto de restauração. Rodar `npx prisma migrate deploy` e `npm run db:seed` (sem `SEED_DEMO`).
- [ ] O usuário do app **não** deve ser dono das tabelas, assim ele não consegue desligar os triggers. Aplicar as migrações com outro usuário.
- [ ] Segredos (`APP_SECRET`, `AUTH_SECRET`, `CRON_SECRET`, OIDC) num cofre. Ver também `AUTH_DEV_LOGIN=false`.
- [ ] App OIDC no IdP da Scanntech e preenchimento de `ADMIN_EMAILS`.
- [ ] SMTP com SPF/DKIM no domínio remetente.
- [ ] Liberação de saída para o Odoo e o agendamento da rotina de sincronização.
- [ ] Certificado digital da empresa enviado pelo painel.
- [ ] Dados da Scanntech de cada país (aba **Países**) e e-mails de cópia.
- [ ] HTTPS, com o proxy repassando `X-Forwarded-For`, que é o IP gravado como evidência.
- [ ] Revisão jurídica dos textos e da política de retenção.
- [ ] Nunca usar `APP_ENV=teste` em produção. Ver SECURITY.md.

## Estrutura

```
prisma/            schema, migrações (inclui triggers de proteção), textos do termo, seed
src/app/[pais]     formulário público
src/app/validar    validação de autenticidade
src/app/admin      painel (SSO)
src/app/api        rotas públicas, admin, cron e auth
src/lib            regras: termos, PDF, selo, Odoo, e-mail, auditoria, países
tests/             testes unitários (vitest)
```
