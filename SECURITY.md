# Segurança: Termos de Autorização Scanntech

Este documento é para o time de TI/segurança. Ele descreve o que o sistema protege, o que já está implementado no código, os riscos conhecidos e o que precisa ser feito na infraestrutura antes de entrar em produção. A implantação passo a passo está em [docs/ENTREGA.md](docs/ENTREGA.md).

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
- Os POST públicos só aceitam chamadas do próprio site (`Origin`/`Sec-Fetch-Site`, contra CSRF), com corpo de até 64 KB (20 MB só para o envio do PDF em `/validar`).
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
- **CodeQL** (análise estática de segurança) roda a cada alteração e toda semana.
- As atualizações de segurança das dependências são propostas automaticamente.
- `package-lock.json` versionado, e `npm ci` no build.

## Dados pessoais tratados

| Dado | De quem | Onde fica | Para quê |
|---|---|---|---|
| Nome, documento (CPF/RUT/…), cargo, e-mail e telefone | Quem assina pelo varejo | Tabela `Termo` | Identificar o signatário |
| Razão social, documento, cidade/estado | Varejo (pessoa jurídica) | Tabela `Termo` | Partes do termo |
| IP, navegador, data/hora e, se a pessoa permitir, localização | Quem assina | `Termo` e `EventoAuditoria` | Evidência da assinatura |
| PDF assinado (contém os dados acima) | Quem assina | `Termo.pdfFinal` (no banco) | Comprovante |
| E-mail e nome dos usuários internos | Equipe Scanntech | `Usuario` e log | Controle de acesso |

Não há senhas de usuários (o login é por SSO) nem dados de cartão. O código de confirmação nunca é guardado em texto: só o HMAC dele. O sistema não usa cookies de terceiros, analytics nem rastreamento.

## Superfície de ataque

| Entrada | Proteção |
|---|---|
| Formulário público `/{pais}` e `/api/publico/*` | Validação zod, limite por IP, checagem de origem, corpo ≤ 64 KB, token de 256 bits por termo, código por e-mail (10 min, 5 tentativas) |
| `/validar` | Só confirma se um hash/código existe; não devolve dados pessoais além dos impressos no próprio PDF |
| `/admin` e server actions | SSO OIDC (PKCE + state), domínio permitido, perfil por tela, checagem de origem nativa do Next.js |
| `/api/v1/*` | Chave de 256 bits (só hash no banco), escopo por país, validade, somente GET, 120 req/min por chave, bloqueio por IP após falhas |
| `/api/cron/odoo-sync` | Segredo comparado em tempo constante |
| Saídas: webhooks | Só HTTPS para IP público, sem redirecionamento, assinatura HMAC |
| Saídas: Odoo e SMTP | Destinos configurados só por administrador; segredos criptografados no banco |

## Riscos conhecidos e recomendações

| Ponto | Situação | Recomendação |
|---|---|---|
| IP de evidência vem de `X-Forwarded-For` | Correto atrás de um proxy que substitui o cabeçalho | Configurar o proxy como em docs/ENTREGA.md e não expor a porta 3000 |
| `APP_ENV=teste` em produção | Libera login sem SSO | Nunca definir; quando ativo, todas as páginas mostram a faixa "Ambiente de teste" |
| Biblioteca de login `next-auth` v5 | Versão beta (a v5 é a recomendada para o Next.js 15) | Acompanhar e atualizar para a versão estável quando sair |
| Atualizações maiores pendentes (Next.js 16, Prisma 7) | Atualizações propostas; não aplicadas porque mudam APIs | Planejar atualização com teste completo; as versões atuais recebem correções de segurança |
| Assinatura por código de e-mail | Prova a posse do e-mail, não a identidade civil | Para mais força: selo ICP-Brasil no PDF (já suportado) e, se o jurídico exigir, assinatura qualificada |
| Limite de requisições guardado no PostgreSQL | Suficiente para um servidor; não substitui proteção contra DDoS | WAF/CDN na frente |
| PDFs guardados no banco | O backup contém dados pessoais | Backup criptografado e com acesso restrito |
| Retenção | Não há expurgo automático | Definir prazo com o jurídico (LGPD e leis locais) |

## Escopo sugerido para o pentest

1. Formulário público: enumeração de termos, reuso/força bruta do código, injeção nos campos (texto vai para o PDF e para os e-mails), limite de requisições.
2. Controle de acesso do painel: Leitor tentando ações de Administrador, acesso sem sessão a `/api/admin/*`, troca de IDs (IDOR) em termos e PDFs.
3. API `/api/v1`: chave de um país lendo outro país, chave revogada ou expirada, métodos diferentes de GET.
4. Webhooks: SSRF para endereços internos.
5. Cabeçalhos e CSP: XSS refletido/armazenado em nomes de empresa, cargo e textos do termo.
6. Integridade: tentar alterar o log ou um termo assinado com o usuário da aplicação no banco.

## O que a TI precisa fazer (infraestrutura)

- [ ] **Não usar `APP_ENV=teste` em produção.** Esse modo libera login sem SSO (qualquer e-mail do domínio permitido entra como admin) e mostra o código de verificação na tela. Serve só para homologação com dados fictícios; quando ativo, as páginas mostram a faixa "Ambiente de teste".
- [ ] Gerar `APP_SECRET` e `AUTH_SECRET` longos e aleatórios (`openssl rand -base64 48`) e guardá-los num cofre de segredos. Trocar o `APP_SECRET` depois exige re-cadastrar as configurações secretas.
- [ ] Configurar o SSO (Entra ID/Google/Okta) com `AUTH_OIDC_*` e restringir `ALLOWED_EMAIL_DOMAINS`.
- [ ] HTTPS obrigatório (TLS 1.2+) com domínio próprio (`APP_URL`).
- [ ] WAF / proteção contra DDoS na frente do site (Cloudflare, AWS WAF etc.).
- [ ] PostgreSQL com TLS (`sslmode=require`), acesso só pela rede da aplicação, um usuário do app **sem posse das tabelas** (ele não pode conseguir remover os gatilhos; ver docs/ENTREGA.md, seção 3), backups diários criptografados com teste de restauração.
- [ ] Se possível, replicar o log de auditoria para um armazenamento imutável (WORM) ou SIEM.
- [ ] Definir `CRON_SECRET` para a sincronização com o Odoo.
- [ ] Certificado ICP-Brasil (e-CNPJ A1) para o selo do PDF.
- [ ] Monitorar os eventos `codigo.invalido`, `api.consulta` fora do padrão e `webhook.falha`.
- [ ] Teste de invasão (pentest) antes do go-live, e revisão jurídica dos textos (BR e ES).
- [ ] Política de retenção (LGPD): por quanto tempo guardar os termos e o log.

## Como reportar uma vulnerabilidade

Não abra issue pública. Envie para o time de segurança da Scanntech com os passos para reproduzir.
