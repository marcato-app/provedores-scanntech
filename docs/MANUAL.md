# Manual de uso: Termos de Autorização Scanntech

Este manual explica como usar o sistema no dia a dia. A parte técnica (instalação e segurança) está em [ENTREGA.md](ENTREGA.md) e [SECURITY.md](../SECURITY.md).

O sistema tem três partes:

| Parte | Endereço | Quem usa |
|---|---|---|
| Formulário do varejo | `/br`, `/mx`, `/co`, `/uy`, `/ar`, `/pe`, `/cl` | O varejo, sem login |
| Conferir autenticidade | `/validar` | Qualquer pessoa que recebeu um PDF |
| Painel interno | `/admin` | Equipe Scanntech, com o login SSO |

---

## Parte 1: Formulário do varejo

Cada país tem o seu link. O país vem do endereço e não pode ser trocado na página. O Brasil usa português; os demais países usam espanhol.

Envie ao varejo o link do país dele. A lista completa fica no painel, em **Links dos formulários**.

### Passo 1: Dados

1. **Dados do varejo:** razão social, documento (CNPJ, RUT, RFC, NIT, CUIT ou RUC, conforme o país) e cidade. O sistema confere o dígito verificador do documento.
2. **Compartilhar dados de estoque?** Os dados de vendas são sempre compartilhados; os de estoque, só se o varejo marcar "Sim".
3. **Quem pode ver os dados:** em **Distribuidor(es)** e **Indústria(s)**, digite pelo menos 2 letras do nome ou o documento e escolha na lista. A lista vem do Odoo. Se a empresa não aparecer, use "Não encontrei na lista: adicionar manualmente". É preciso escolher pelo menos uma indústria ou um distribuidor.
4. **Responsável pelo varejo (quem assina):** nome completo, documento, e-mail, cargo e telefone (opcional). Marque "Declaro que tenho poderes para assinar em nome deste varejo".
5. Clique em **Continuar**.

### Passo 2: Revisão do termo

1. O texto completo aparece já com os dados preenchidos. É exatamente esse texto que será assinado.
2. Marque as duas confirmações: a de aceite do termo e a de ciência sobre o uso dos dados pessoais.
3. Opcional: permitir registrar a localização do dispositivo (reforça a prova da assinatura).
4. Clique em **Enviar código de confirmação**.

### Passo 3: Assinatura

1. O responsável recebe por e-mail um código de 6 dígitos, válido por 10 minutos.
2. Ele digita o código e clica em **Assinar o termo**. São permitidas até 5 tentativas. Se o código não chegar, use **Reenviar código** (o botão libera após alguns segundos).
3. Pronto: aparece "Termo assinado!", com o número do documento, o código de verificação (SHA-256) e o botão **Baixar PDF assinado**.

O PDF assinado vai por e-mail para quem assinou e para os e-mails de cópia da Scanntech daquele país.

Se o termo for preenchido e não assinado, ele expira depois do prazo definido em **Configurações → Geral**.

---

## Parte 2: Conferir autenticidade (`/validar`)

Serve para qualquer pessoa confirmar que um PDF é verdadeiro e não foi alterado.

1. Abra `/validar`.
2. Envie o arquivo PDF **ou** digite o código de verificação (SHA-256) impresso no documento.
3. Clique em **Conferir**.

| Resultado | Significado |
|---|---|
| Documento autêntico | O PDF foi gerado por este sistema e está intacto. Mostra quem assinou e quando |
| Atenção: este termo foi revogado | O PDF é verdadeiro, mas o termo foi cancelado depois |
| Documento não reconhecido | O arquivo não saiu deste sistema ou foi alterado (mesmo um único caractere) |

---

## Parte 3: Painel interno (`/admin`)

### Entrar

Abra `/admin` e entre com a conta Scanntech (SSO). Só entra quem foi cadastrado em **Usuários** ou está na lista de administradores do servidor. Quem não tem acesso vê "Acesso negado". A sessão dura 8 horas.

Há dois perfis:

| Perfil | Pode |
|---|---|
| **Leitor** | Consultar termos, baixar PDFs, exportar CSV, reenviar PDF, ver o log e a lista de empresas |
| **Administrador** | Tudo do Leitor, mais: revogar termos, sincronizar e editar a lista de empresas, configurações, textos do termo, usuários, API e integrações |

O menu lateral tem três grupos: **Consulta**, **Administração** (só administradores) e **Links públicos**.

### Termos (tela inicial)

- No topo: total de **Assinados**, **Assinados neste mês**, **Aguardando assinatura** e **Revogados**.
- **Busca:** por número, varejo, CNPJ/documento, signatário ou indústria.
- **Situação:** Assinado, Revogado, Aguardando código, Preenchido, não assinado, Expirado.
- **Filtros:** país, estoque (sim/não) e período (De/Até).
- **Exportar CSV:** baixa a lista com os filtros aplicados (abre no Excel).
- Clique numa linha para abrir o termo.

### Detalhe do termo

Mostra:

- **Varejo**, **Quem pode receber os dados** (indústrias e distribuidores) e **Signatário**.
- **Texto que foi aceito**, exatamente como o varejo viu.
- **Assinatura:** data, confirmação por código, IP e navegador, localização (se permitida), selo digital e os códigos de verificação.
- **Linha do tempo:** cada passo, do preenchimento à assinatura.

Ações:

- **Baixar PDF.**
- **Reenviar o PDF por e-mail:** sem preencher nada, vai para o signatário e para as cópias do país. Pode informar outro e-mail.
- **Revogar este termo** (Administrador): use quando o varejo pedir o cancelamento. O motivo é obrigatório. O termo continua no histórico, marcado como revogado, e `/validar` passa a avisar que ele foi revogado.

Um termo assinado nunca pode ser editado nem apagado.

### Log de auditoria

Registra tudo: preenchimentos, códigos enviados, assinaturas, consultas, downloads, exportações, mudanças de configuração e leituras pela API, com usuário, IP e navegador.

- Filtre por usuário e por tipo de evento.
- **Verificar integridade:** confere se algum registro foi alterado ou removido. O resultado esperado é "Cadeia íntegra", com o número de eventos conferidos.

### Indústrias e distribuidores

É a lista que aparece no formulário.

- Vem do Odoo, atualizada automaticamente uma vez por dia. **Sincronizar agora** (Administrador) atualiza na hora.
- **Adicionar empresa** (Administrador): cadastro manual de quem ainda não está no Odoo.
- **Ocultar / Mostrar** (Administrador): tira ou devolve uma empresa do formulário, sem apagar.
- Filtros por país, tipo e situação.

### Configurações (Administrador)

| Aba | O que tem |
|---|---|
| **Integração Odoo** | Endereço, chave de acesso e filtros. **Testar conexão** e **Sincronizar agora**. Mostra a última sincronização e quantas empresas foram importadas por país |
| **E-mail** | Conta que envia o código e o PDF. **Enviar teste** confirma que está funcionando |
| **Certificado digital** | Envio do certificado (.pfx ou .p12) que sela os PDFs. Sem ele, os PDFs continuam válidos e conferíveis em `/validar`, só sem o selo digital |
| **Países** | Para cada país: formulário ligado ou desligado, dados da Scanntech que aparecem no termo, contato e e-mails que recebem cópia de cada termo assinado (separados por vírgula) |
| **Geral** | Prazo, em dias, para concluir a assinatura |

Senhas e chaves salvas não aparecem de novo na tela. Para trocar, cole o novo valor.

### Textos do termo (Administrador)

Cada país tem o seu texto, com versões.

1. Escolha o país.
2. Edite o título e o texto. O guia de formatação mostra os campos automáticos (preenchidos com os dados do formulário).
3. **Salvar como nova versão.** Ela fica como "Não publicada". Se marcar **Publicar já** antes de salvar, ela passa a valer na hora.
4. **Publicar:** a partir daí, novos termos usam essa versão.

Termos já assinados continuam com o texto da versão que foi aceita. A coluna **Termos assinados** mostra quantos usam cada versão.

### Usuários (Administrador)

- **Dar acesso:** informe o e-mail Scanntech e o perfil (Leitor ou Administrador).
- Para mudar o perfil, informe o mesmo e-mail com o novo perfil.
- **Remover:** tira o acesso.
- Os administradores definidos no servidor aparecem como "Permanente" e não podem ser removidos pelo painel.

### API e integrações (Administrador)

Para outros sistemas, como o Apps Scanntech, lerem os termos.

**Chaves de acesso**

1. Preencha **Nome (quem vai usar)**, a validade e, se quiser, limite a países.
2. **Criar chave.** A chave aparece **uma única vez**: copie e entregue a quem vai integrar.
3. Para cortar o acesso, revogue a chave. Ela para de funcionar na hora.

**Avisos automáticos (webhooks)**

O sistema avisa outro sistema quando um termo é assinado ou revogado.

1. Informe o endereço (https), um nome e os eventos.
2. **Criar aviso.** **Testar** envia um aviso de exemplo.

A seção **Como usar (para quem vai integrar)** traz os endereços da API e o formato dos dados.

### Links dos formulários

Lista o link de cada país, com a situação (**No ar** ou **Desligado**). Para ligar ou desligar um país, use **Configurações → Países**.

---

## Dúvidas frequentes

**O código não chegou.** Confira a caixa de spam e se o e-mail foi digitado certo. Use "Reenviar código". Se nada chegar, um administrador confere **Configurações → E-mail → Enviar teste**.

**A empresa não aparece na lista.** O varejo pode usar "Não encontrei na lista: adicionar manualmente". Para ela aparecer nas próximas vezes, cadastre no Odoo (e sincronize) ou use **Adicionar empresa**.

**O varejo quer cancelar a autorização.** Abra o termo e use **Revogar este termo**, informando o motivo.

**Preciso de um novo termo para o mesmo varejo** (por exemplo, para incluir uma indústria). O varejo preenche um novo termo pelo link do país. Se o anterior não valer mais, revogue-o.

**Como provar que um PDF é verdadeiro?** Envie-o em `/validar`. O painel também mostra, em cada termo, todos os registros da assinatura e o histórico no log de auditoria.
