# Segurança: Termos de Autorização Scanntech

Este documento é para o time de TI/segurança. Ele descreve o que o sistema protege, o que já está implementado no código e o que precisa ser feito na infraestrutura antes de entrar em produção.

## Tecnologia

| Camada | Escolha | Por quê |
|---|---|---|
| Linguagem | **TypeScript** (tipagem estática) | Elimina classes inteiras de erro em tempo de compilação |
| Servidor/site | **Next.js 15 / React 19 / Node.js 22 LTS** | React escapa todo texto por padrão (anti-XSS); server actions têm checagem de origem nativa |
| Banco | **PostgreSQL 16** via **Prisma** | Consultas sempre parametrizadas (sem SQL injection); gatilhos no banco protegem o log |
| Validação | **zod** em toda entrada pública | Tamanho, formato e dígito verificador de cada campo |
| Login interno | **OpenID Connect (SSO Scanntech)** com PKCE + state | Sem senhas próprias no sistema |

A segurança não vem da linguagem em si; vem das práticas abaixo. Esta stack é madura, muito usada e recebe correções rápidas.

## O que protegemos

1. **Dados pessoais** (LGPD e leis equivalentes): nome, e-mail, CPF/documento e cargo de quem assina, além dos dados do varejo.
2. **Integridade da prova**: o termo assinado, o PDF e o log não podem ser alterados sem que isso seja detectado.
3. **Acesso ao painel e à API**: só pessoas e sistemas autorizados da Scanntech.

## Controles implementados

### Prova e integridade
- O texto aceito é guardado exatamente como foi exibido, com hash SHA-256.
- O PDF final pode ser selado com certificado ICP-Brasil (PAdES); o hash dele fica no próprio documento e em `/validar`.
- **Log encadeado**: cada evento guarda o hash do anterior. Qualquer alteração quebra a cadeia, e o painel tem um botão "Verificar integridade".
- **Gatilhos no PostgreSQL**: o log só aceita inclusão (UPDATE/DELETE/TRUNCATE são recusados), e um termo assinado não pode ser alterado nem apagado, só revogado.

### Formulário público (sem login)
- Cada termo tem um token aleatório de 256 bits; só o HMAC dele fica no banco.
- A assinatura exige um código de 6 dígitos enviado por e-mail: guardado como HMAC, vale 10 minutos, aceita no máximo 5 tentativas.
- Limite de requisições por IP em todas as rotas públicas (tabela `LimiteRequisicao`).
- Os POST públicos só aceitam chamadas do próprio site (`Origin`/`Sec-Fetch-Site`, contra CSRF), com corpo de até 64 KB.
- Toda entrada é validada com zod, incluindo o dígito verificador de CPF/CNPJ/RUT/CUIT/RUC/NIT.

### Painel interno
- Login só por SSO, restrito aos domínios de `ALLOWED_EMAIL_DOMAINS`. Os papéis (Administrador/Leitor) são definidos no painel.
- A sessão expira em 8 horas. Os cookies são `HttpOnly`, `SameSite=Lax` e `Secure` em HTTPS.
- Toda consulta, exportação, download e mudança de configuração entra no log com usuário, IP e navegador.
- Os segredos de configuração (chave do Odoo, senha SMTP, certificado) ficam no banco criptografados com **AES-256-GCM**.

### API de leitura (`/api/v1`) e webhooks
- Chaves de 256 bits. Só o hash SHA-256 fica no banco, e o valor aparece uma única vez, na criação.
- As chaves podem ser limitadas por país, têm validade e podem ser revogadas na hora.
- A API é **somente leitura**: o middleware recusa qualquer método que não seja GET.
- Limite de 120 requisições por minuto por chave. Depois de 30 chaves erradas em 10 minutos, o IP fica bloqueado.
- Cada leitura vai para o log de auditoria.
- Os webhooks saem assinados com HMAC-SHA256 e carimbo de tempo, só para HTTPS e IPs públicos (proteção contra SSRF), sem seguir redirecionamentos.

### Navegador
- **Content-Security-Policy com nonce** em todas as páginas: só executam scripts do próprio site, nada de terceiros.
- `frame-ancestors 'none'` e `X-Frame-Options: DENY`, contra clickjacking.
- HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` e `Cross-Origin-Resource-Policy`.
- Nenhum CDN ou script externo: as fontes e o logo são servidos pelo próprio site.
- O cabeçalho `X-Powered-By` foi removido, e as respostas com dados pessoais têm `Cache-Control: no-store`.

### Cadeia de dependências
- O CI roda `npm audit` (falha com vulnerabilidade moderada ou maior), além de typecheck, testes e build.
- **CodeQL** (análise estática de segurança) roda em todo push e toda semana.
- **Dependabot** abre PRs de atualização de segurança automaticamente.
- `package-lock.json` versionado, e `npm ci` no build.

## O que a TI precisa fazer (infraestrutura)

- [ ] **Não usar `APP_ENV=teste` em produção.** Esse modo libera login sem SSO (qualquer e-mail do domínio permitido entra como admin) e mostra o código de verificação na tela. Serve só para homologação com dados fictícios.
- [ ] Gerar `APP_SECRET` e `AUTH_SECRET` longos e aleatórios (`openssl rand -base64 48`) e guardá-los num cofre de segredos. Trocar o `APP_SECRET` depois exige re-cadastrar as configurações secretas.
- [ ] Configurar o SSO (Entra ID/Google/Okta) com `AUTH_OIDC_*` e restringir `ALLOWED_EMAIL_DOMAINS`.
- [ ] HTTPS obrigatório (TLS 1.2+) com domínio próprio (`APP_URL`).
- [ ] WAF / proteção contra DDoS na frente do site (Cloudflare, AWS WAF etc.).
- [ ] PostgreSQL com TLS (`sslmode=require`), acesso só pela rede da aplicação, um usuário do app **sem** permissão de superusuário (ele não pode conseguir remover os gatilhos), backups diários criptografados com teste de restauração.
- [ ] Se possível, replicar o log de auditoria para um armazenamento imutável (WORM) ou SIEM.
- [ ] Definir `CRON_SECRET` para a sincronização com o Odoo.
- [ ] Certificado ICP-Brasil (e-CNPJ A1) para o selo do PDF.
- [ ] Monitorar os eventos `codigo.invalido`, `api.consulta` fora do padrão e `webhook.falha`.
- [ ] Teste de invasão (pentest) antes do go-live, e revisão jurídica dos textos (BR e ES).
- [ ] Política de retenção (LGPD): por quanto tempo guardar os termos e o log.

## Como reportar uma vulnerabilidade

Não abra issue pública. Envie para o time de segurança da Scanntech com os passos para reproduzir.
