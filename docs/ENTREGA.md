# Entrega para TI: Termos de Autorização (v1.0.0)

Sistema que substitui o Clicksign no **Termo de Autorização para Compartilhamento de Dados (Varejo → Distribuidor e/ou Indústria)**. Este documento traz o necessário para implantar e operar. Os controles de segurança e o material para a revisão de Segurança estão em [SECURITY.md](../SECURITY.md). O manual de uso está em [MANUAL.md](MANUAL.md). Versão em espanhol: [docs/es](es/ENTREGA.md).

## 1. Visão geral

```
                      ┌──────────────────────── Scanntech ─────────────────────────┐
 Varejo (navegador) ─►│ Proxy HTTPS / WAF ──► App Node.js :3000 ──► PostgreSQL     │
 Equipe (navegador) ─►│ (Apache/Nginx)         (Next.js)                           │
 Apps Scanntech ─────►│                           │                                │
                      └───────────────────────────┼────────────────────────────────┘
                                                   ├──► IdP OIDC (Keycloak/Entra): login do painel
                                                   ├──► SMTP: código de verificação e PDF assinado
                                                   ├──► Odoo REST: indústrias e distribuidores (1x/dia)
                                                   └──► Webhooks HTTPS (opcional): avisos de assinatura/revogação
```

| Rota | Quem acessa | Autenticação |
|---|---|---|
| `/br`, `/mx`, `/co`, `/uy`, `/ar`, `/pe`, `/cl` | Varejo | Pública (um link por país) |
| `/validar` | Qualquer pessoa | Pública (confere a autenticidade de um PDF) |
| `/api/publico/*` | O próprio formulário | Pública, com limite por IP e checagem de origem |
| `/admin` | Equipe Scanntech | SSO (OIDC) + perfil Administrador/Leitor |
| `/api/v1/*` | Apps Scanntech e outros sistemas | Chave de API, somente leitura |
| `/api/cron/odoo-sync` | Agendador do servidor | `Authorization: Bearer <CRON_SECRET>` |

Um único processo Node.js atende tudo. Não há fila, cache externo nem armazenamento de arquivos: termos, PDFs, log e configurações ficam no PostgreSQL.

## 2. Requisitos

| Item | Mínimo |
|---|---|
| Runtime | Node.js 22 LTS **ou** Docker (o `Dockerfile` está pronto) |
| Banco | PostgreSQL 14+ (testado no 16), com backup diário |
| Máquina | 1 vCPU / 1 GB RAM bastam para o volume esperado |
| Rede de entrada | Domínio próprio com TLS 1.2+ (ex.: `termos.scanntech.com`) |
| Rede de saída | IdP OIDC, SMTP, Odoo e, se usados, os destinos de webhook |

## 3. Banco de dados

Use **dois usuários**. O dono aplica as migrações; a aplicação roda com um usuário sem posse das tabelas, para não conseguir desligar os gatilhos que tornam o log inalterável. Esta configuração foi testada.

```sql
-- como superusuário
CREATE ROLE termos_owner LOGIN PASSWORD '<senha forte>';
CREATE ROLE termos_app   LOGIN PASSWORD '<senha forte>';
CREATE DATABASE termos OWNER termos_owner;
\c termos
ALTER SCHEMA public OWNER TO termos_owner;
```

Aplique as migrações e os textos iniciais do termo **como `termos_owner`**:

```bash
DATABASE_URL="postgresql://termos_owner:<senha>@<host>:5432/termos?sslmode=require" npx prisma migrate deploy
```

```bash
DATABASE_URL="postgresql://termos_owner:<senha>@<host>:5432/termos?sslmode=require" npx tsx prisma/seed.ts
```

Depois dê à aplicação só leitura e escrita de dados:

```sql
-- como termos_owner
GRANT USAGE ON SCHEMA public TO termos_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO termos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO termos_app;
ALTER DEFAULT PRIVILEGES FOR ROLE termos_owner IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO termos_app;
ALTER DEFAULT PRIVILEGES FOR ROLE termos_owner IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO termos_app;
```

Mesmo com `DELETE`, os gatilhos recusam alteração e exclusão do log e de termos assinados.

## 4. Variáveis de ambiente (produção)

| Variável | Obrigatória | Valor |
|---|---|---|
| `DATABASE_URL` | Sim | Conexão do `termos_app`, com `sslmode=require` |
| `APP_URL` | Sim | Endereço público, ex.: `https://termos.scanntech.com` (vai nos e-mails e no PDF) |
| `APP_SECRET` | Sim | `openssl rand -base64 48`. Criptografa os segredos salvos no banco. **Não trocar depois** |
| `AUTH_SECRET` | Sim | `openssl rand -base64 48`. Assina a sessão do painel |
| `AUTH_OIDC_ISSUER` / `AUTH_OIDC_ID` / `AUTH_OIDC_SECRET` | Sim | Cliente OIDC (seção 6) |
| `AUTH_OIDC_NAME` | Não | Texto do botão de login (padrão "SSO Scanntech") |
| `ALLOWED_EMAIL_DOMAINS` | Sim | `scanntech.com` (separe outros domínios por vírgula) |
| `ADMIN_EMAILS` | Sim | Primeiros administradores; os demais são cadastrados no painel |
| `CRON_SECRET` | Sim | Valor longo e aleatório para a sincronização com o Odoo |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` / `SMTP_FROM` | Não | Também podem ser preenchidos no painel |
| `APP_ENV` | **Não definir** | `teste` libera login sem SSO e mostra o código na tela. Quando ativo, todas as páginas exibem a faixa "Ambiente de teste" |
| `AUTH_DEV_LOGIN` | **Não definir** | Só para desenvolvimento local |

Guarde os segredos num cofre, não em arquivo no servidor.

## 5. Implantação

### Opção A: Docker

```bash
docker build -t termos-autorizacao:1.0.0 .
```

```bash
docker run -d --name termos --restart unless-stopped -p 127.0.0.1:3000:3000 --env-file /caminho/seguro/termos.env termos-autorizacao:1.0.0
```

A imagem roda como usuário sem privilégios (`uid 1001`). Para as migrações, use o estágio `build` (`docker build --target build`) com o `DATABASE_URL` do `termos_owner`.

### Opção B: Node.js direto (ex.: mesmo servidor das landings)

```bash
npm ci
```

```bash
npm run build
```

```bash
node .next/standalone/server.js
```

Rode como serviço (systemd), com `PORT=3000`, `HOSTNAME=127.0.0.1` e as variáveis da seção 4.

### Proxy HTTPS

A aplicação faz o próprio login OIDC. **Não** coloque `mod_auth_openidc` na frente: o formulário do varejo é público.

O IP gravado como evidência da assinatura vem de `X-Forwarded-For`. O proxy precisa **substituir** esse cabeçalho pelo IP real do cliente, e a porta 3000 não pode ficar acessível de fora.

Exemplo Apache:

```apache
<VirtualHost *:443>
  ServerName termos.scanntech.com
  SSLEngine on
  # ... certificados ...
  ProxyPreserveHost On
  RequestHeader set X-Forwarded-Proto "https"
  RequestHeader set X-Forwarded-For "expr=%{REMOTE_ADDR}"
  ProxyPass        / http://127.0.0.1:3000/
  ProxyPassReverse / http://127.0.0.1:3000/
</VirtualHost>
```

Exemplo Nginx: `proxy_set_header X-Forwarded-For $remote_addr;` e `proxy_set_header X-Forwarded-Proto https;`.

Se houver outro proxy ou WAF antes deste (ex.: Cloudflare), configure-o para informar o IP real (no Apache, `mod_remoteip`), senão todo acesso aparece com o IP do WAF.

Os cabeçalhos de segurança (CSP com nonce, HSTS, X-Frame-Options etc.) já saem da aplicação. Não é preciso repeti-los no proxy.

## 6. SSO do painel

Crie um cliente OIDC **confidencial** no provedor de identidade da Scanntech:

| Campo | Valor |
|---|---|
| Redirect URI | `https://<APP_URL>/api/auth/callback/sso` |
| Fluxo | Authorization Code com PKCE |
| Escopos | `openid email profile` (o e-mail precisa vir no token) |
| Issuer (Keycloak) | `https://<keycloak>/realms/<realm>`, num realm de **funcionários** |
| Issuer (Entra ID) | `https://login.microsoftonline.com/<tenant>/v2.0` |

Quem entra no painel: e-mails de `ADMIN_EMAILS` e usuários cadastrados em **Usuários** (perfis Administrador ou Leitor), sempre dos domínios de `ALLOWED_EMAIL_DOMAINS`. Os demais veem "sem acesso". A sessão expira em 8 horas.

## 7. Depois de subir (no painel, como administrador)

1. **Configurações → E-mail:** SMTP e remetente. Configure SPF e DKIM no domínio remetente. Use "Enviar teste".
2. **Configurações → Integração Odoo:** endereço, chave de API e países atendidos. Clique em "Testar conexão" e depois em "Sincronizar agora".
3. **Configurações → Certificado digital** (opcional): e-CNPJ A1 (.pfx/.p12) para o selo PAdES nos PDFs.
4. **Configurações → Países:** razão social, documento e endereço da Scanntech local, contatos e e-mails que recebem cópia.
5. **Textos do termo:** revisão jurídica dos textos BR e ES antes de publicar.
6. **Usuários:** cadastrar a equipe.
7. **API e integrações:** criar a chave do Apps Scanntech (aparece uma única vez).

## 8. Operação

| Tarefa | Como |
|---|---|
| Sincronização com o Odoo | Agendar 1x/dia: `curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<APP_URL>/api/cron/odoo-sync` |
| Backup | Diário, criptografado, com teste de restauração. Contém dados pessoais |
| Logs da aplicação | Saída padrão (stdout/stderr) do processo ou contêiner |
| Log de auditoria | No próprio banco. Botão "Verificar integridade" em **Log de auditoria** |
| Monitorar | `GET /api/v1/status` com uma chave de monitoramento; picos de `codigo.invalido`, `api.consulta` e `webhook.falha` no log |
| Atualizar | `git pull` → migrações como `termos_owner` → `npm ci && npm run build` (ou nova imagem) → reiniciar |
| Voltar versão | Subir a imagem/tag anterior. As migrações só adicionam estruturas; não há migração destrutiva na v1.0.0 |

## 9. Checklist de go-live

- [ ] Domínio e TLS no ar, proxy substituindo `X-Forwarded-For`, porta 3000 fechada para fora
- [ ] PostgreSQL com TLS, dois usuários (seção 3) e backup testado
- [ ] Segredos gerados e guardados no cofre; `APP_ENV` e `AUTH_DEV_LOGIN` **ausentes**
- [ ] Cliente OIDC criado e login testado com um administrador e um leitor
- [ ] SMTP com SPF/DKIM; e-mail de teste recebido
- [ ] Odoo conectado e sincronizado; rotina diária agendada
- [ ] Dados da Scanntech de cada país e e-mails de cópia preenchidos
- [ ] Textos do termo revisados pelo jurídico (BR e ES)
- [ ] Revisão de Segurança / pentest concluída (escopo em SECURITY.md)
- [ ] Um termo completo assinado em produção, com PDF recebido e conferido em `/validar`

## 10. Pendências de negócio

| Item | Responsável |
|---|---|
| Chave de API do Odoo e fontes de indústrias/distribuidores dos 6 países além do Brasil | Odoo / Comercial |
| Conta de e-mail de envio | TI |
| Certificado e-CNPJ A1 (opcional, para o selo digital) | Jurídico / Financeiro |
| Revisão dos textos do termo e da política de retenção (LGPD e leis locais) | Jurídico |

## 11. Verificações feitas nesta versão

| Verificação | Resultado |
|---|---|
| TypeScript (`npm run typecheck`) | Sem erros |
| Testes automatizados (`npm test`) | 15/15 |
| `npm audit --omit=dev` | 0 vulnerabilidades |
| Análise estática de segurança (CodeQL) e atualização automática de dependências | Ativas |
| Ponta a ponta: preencher, confirmar o código, assinar, receber o PDF, validar, exportar CSV | OK |
| Painel: reenvio, revogação, Leitor barrado em telas de administrador, domínio externo recusado | OK |
| API: chave, filtro por país, chave revogada, PDF com hash conferido, webhook assinado | OK |
| CSP: nenhuma violação nas páginas | OK |
| Aplicação rodando com `termos_app` (sem posse das tabelas); tentativa de desligar os gatilhos recusada | OK |
