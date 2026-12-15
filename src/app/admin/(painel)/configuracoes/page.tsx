import Link from "next/link";
import { Papel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { configParaPainel, lerConfigPais } from "@/lib/config";
import { PAISES, CODIGOS_PAIS, obterPais } from "@/lib/paises";
import { Bandeira } from "@/components/Bandeira";
import { AcaoForm, BotaoAcao, Enviar } from "@/components/AcaoForm";
import { acaoSincronizarOdoo, acaoTestarEmail, acaoTestarOdoo, removerSegredo, salvarCertificado, salvarConfiguracoes, salvarPais } from "../../acoes";

const ABAS = [
  ["odoo", "Integração Odoo"],
  ["email", "E-mail"],
  ["certificado", "Certificado digital"],
  ["paises", "Países"],
  ["geral", "Geral"],
] as const;

const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

/** Campo de senha/chave: mostra se já existe e permite trocar ou remover. */
function CampoSegredo({ nome, rotulo, preenchido, dica }: { nome: string; rotulo: string; preenchido: boolean; dica: string }) {
  return (
    <div className="campo">
      <label>
        {rotulo}{" "}
        {preenchido ? <span className="pilula pilula-verde">Cadastrada</span> : <span className="pilula">Não cadastrada</span>}
      </label>
      <input name={nome} type="password" autoComplete="new-password" placeholder={preenchido ? "Para trocar, cole o novo valor" : dica} />
    </div>
  );
}

function RemoverSegredo({ chave, texto }: { chave: string; texto: string }) {
  return (
    <AcaoForm acao={removerSegredo} className="remover-segredo" confirmar={`${texto}?`}>
      <input type="hidden" name="chave" value={chave} />
      <Enviar className="btn btn-link btn-p texto-perigo">{texto}</Enviar>
    </AcaoForm>
  );
}

export default async function Configuracoes({ searchParams }: { searchParams: Promise<{ aba?: string; pais?: string }> }) {
  const u = await exigirUsuario(Papel.ADMIN);
  const sp = await searchParams;
  const aba = sp.aba ?? "odoo";
  const c = await configParaPainel();
  const v = (k: string) => c[k]?.valor ?? "";
  const pre = (k: string) => !!c[k]?.preenchido;

  return (
    <>
      <h1>Configurações</h1>
      <p className="ajuda">Senhas e chaves são guardadas com criptografia e não são exibidas novamente. Toda alteração fica registrada no log de auditoria.</p>
      <nav className="abas">
        {ABAS.map(([id, nome]) => (
          <Link key={id} href={`?aba=${id}`} className={aba === id ? "ativo" : ""}>{nome}</Link>
        ))}
      </nav>

      {aba === "odoo" && <AbaOdoo v={v} pre={pre} />}

      {aba === "email" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Servidor de envio</h2>
            <p className="ajuda">Conta usada para enviar o código de verificação e o PDF assinado.</p>
            <div className={`alerta ${v("smtpHost") ? "alerta-ok" : "alerta-aviso"}`}>
              {v("smtpHost") ? `Enviando por ${v("smtpHost")}` : "Usando o servidor de e-mail padrão da hospedagem."}
            </div>
            <AcaoForm acao={salvarConfiguracoes}>
              <div className="form-linha">
                <div className="campo"><label>Servidor SMTP</label><input name="smtpHost" defaultValue={v("smtpHost")} placeholder="smtp.office365.com" /></div>
                <div className="campo"><label>Porta</label><input name="smtpPorta" defaultValue={v("smtpPorta")} inputMode="numeric" /></div>
              </div>
              <div className="campo"><label>Usuário</label><input name="smtpUsuario" defaultValue={v("smtpUsuario")} autoComplete="off" /></div>
              <CampoSegredo nome="smtpSenha" rotulo="Senha" preenchido={pre("smtpSenha")} dica="Senha da conta de envio" />
              <div className="campo"><label>Remetente</label><input name="smtpRemetente" defaultValue={v("smtpRemetente")} placeholder="Scanntech <nao-responda@scanntech.com>" /></div>
              <Enviar>Salvar</Enviar>
            </AcaoForm>
            {pre("smtpSenha") && <RemoverSegredo chave="smtpSenha" texto="Remover senha cadastrada" />}
          </div>
          <div className="cartao">
            <h2>Enviar e-mail de teste</h2>
            <p className="ajuda">Confirma que a conta está enviando corretamente.</p>
            <AcaoForm acao={acaoTestarEmail}>
              <div className="campo"><label>Destinatário</label><input name="para" defaultValue={u.email} type="email" /></div>
              <Enviar className="botao botao-borda">Enviar teste</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}

      {aba === "certificado" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Assinatura digital dos PDFs</h2>
            <p>
              Com o certificado <strong>e-CNPJ ICP-Brasil (A1)</strong> da Scanntech, cada PDF assinado recebe um selo digital
              (padrão PAdES). Qualquer alteração no arquivo passa a ser detectada pelo Adobe Reader e pelo validador do ITI.
            </p>
            <div className={`alerta ${pre("certificadoP12") ? "alerta-ok" : "alerta-aviso"}`}>
              {pre("certificadoP12")
                ? <>Certificado ativo: <strong>{v("certificadoNome")}</strong></>
                : "Nenhum certificado instalado. Os PDFs continuam válidos pelo código de verificação e pelo log de auditoria."}
            </div>
            <AcaoForm acao={salvarCertificado}>
              <div className="campo">
                <label>{pre("certificadoP12") ? "Substituir certificado" : "Arquivo do certificado"}</label>
                <input className="arquivo" type="file" name="arquivo" accept=".pfx,.p12,application/x-pkcs12" />
                <p className="ajuda" style={{ marginTop: 4 }}>Arquivo .pfx ou .p12.</p>
              </div>
              <div className="campo"><label>Senha do certificado</label><input type="password" name="senha" autoComplete="new-password" /></div>
              <Enviar>Instalar certificado</Enviar>
            </AcaoForm>
            {pre("certificadoP12") && (
              <AcaoForm acao={salvarCertificado} className="remover-segredo" confirmar="Remover o certificado? Os próximos PDFs não terão selo digital.">
                <input type="hidden" name="remover" value="on" />
                <Enviar className="btn btn-link btn-p texto-perigo">Remover certificado</Enviar>
              </AcaoForm>
            )}
          </div>
        </div>
      )}

      {aba === "paises" && <AbaPaises pais={sp.pais} />}

      {aba === "geral" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Prazos</h2>
            <AcaoForm acao={salvarConfiguracoes}>
              <div className="campo">
                <label>Prazo para concluir a assinatura (dias)</label>
                <input name="validadeDias" defaultValue={v("validadeDias")} inputMode="numeric" />
                <p className="ajuda" style={{ marginTop: 4 }}>Depois desse prazo, um termo preenchido e não assinado expira.</p>
              </div>
              <Enviar>Salvar</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}
    </>
  );
}

async function AbaOdoo({ v, pre }: { v: (k: string) => string; pre: (k: string) => boolean }) {
  const [ultima, porPais] = await Promise.all([
    prisma.eventoAuditoria.findFirst({ where: { tipo: { in: ["odoo.sincronizado", "odoo.falha"] } }, orderBy: { id: "desc" }, select: { tipo: true, criadoEm: true } }),
    prisma.empresa.groupBy({ by: ["pais"], where: { ativo: true, origem: "odoo" }, _count: true }),
  ]);
  const total = porPais.reduce((n, p) => n + p._count, 0);
  const paises = v("odooPaises").split(",").map((p) => p.trim()).filter(Boolean);
  const conectado = pre("odooChave") && !!v("odooUrl");

  return (
    <div className="detalhe-grade">
      <div className="cartao">
        <h2>Conexão</h2>
        <AcaoForm acao={salvarConfiguracoes}>
          <div className="campo"><label>Endereço do Odoo</label><input name="odooUrl" defaultValue={v("odooUrl")} placeholder="https://odoo.scanntech.com" /></div>
          <CampoSegredo nome="odooChave" rotulo="Chave de acesso" preenchido={pre("odooChave")} dica="A mesma chave do app Liberação de Provedores" />
          <fieldset className="escolha-paises">
            <legend>Países atendidos por este Odoo</legend>
            <input type="hidden" name="odooPaises__form" value="1" />
            {CODIGOS_PAIS.map((p) => (
              <label key={p}><input type="checkbox" name="odooPaises" value={p} defaultChecked={paises.includes(p)} /> <Bandeira pais={p} largura={18} /> {PAISES[p].nome}</label>
            ))}
          </fieldset>

          <details className="avancado">
            <summary>Configurações avançadas</summary>
            <p className="ajuda">Só altere com orientação do time de TI.</p>
            <div className="campo">
              <label>Tipo de integração</label>
              <select name="odooProtocolo" defaultValue={v("odooProtocolo")}>
                <option value="rest">API REST Scanntech (padrão)</option>
                <option value="json2">Odoo JSON-2 (versão 19 ou superior)</option>
                <option value="jsonrpc">Odoo JSON-RPC (até a versão 18)</option>
              </select>
            </div>
            <div className="form-linha">
              <div className="campo"><label>Lista de indústrias</label><input name="odooEndpointIndustria" defaultValue={v("odooEndpointIndustria")} /></div>
              <div className="campo"><label>Lista de distribuidores</label><input name="odooEndpointDistribuidor" defaultValue={v("odooEndpointDistribuidor")} /></div>
            </div>
            <div className="form-linha">
              <div className="campo"><label>Campo da razão social</label><input name="odooCampoNome" defaultValue={v("odooCampoNome")} /></div>
              <div className="campo"><label>Campo do documento</label><input name="odooCampoDoc" defaultValue={v("odooCampoDoc")} /></div>
            </div>
            <div className="form-linha">
              <div className="campo"><label>Banco de dados</label><input name="odooBanco" defaultValue={v("odooBanco")} /></div>
              <div className="campo"><label>Usuário</label><input name="odooUsuario" defaultValue={v("odooUsuario")} /></div>
            </div>
            <div className="campo"><label>Modelo</label><input name="odooModelo" defaultValue={v("odooModelo")} /></div>
            <div className="campo"><label>Filtro de indústrias</label><textarea name="odooDominioIndustria" rows={2} defaultValue={v("odooDominioIndustria")} /></div>
            <div className="campo"><label>Filtro de distribuidores</label><textarea name="odooDominioDistribuidor" rows={2} defaultValue={v("odooDominioDistribuidor")} /></div>
          </details>
          <Enviar>Salvar</Enviar>
        </AcaoForm>
        {pre("odooChave") && <RemoverSegredo chave="odooChave" texto="Remover chave cadastrada" />}
      </div>

      <div className="cartao">
        <h2>Situação</h2>
        <dl className="status-lista">
          <div><dt>Conexão</dt><dd>{conectado ? <span className="pilula pilula-verde">Configurada</span> : <span className="pilula pilula-amarelo">Pendente</span>}</dd></div>
          <div>
            <dt>Última sincronização</dt>
            <dd>{ultima ? <>{fmt(ultima.criadoEm)}{ultima.tipo === "odoo.falha" && <> · <span className="pilula pilula-vermelho">Falhou</span></>}</> : "Nunca"}</dd>
          </div>
          <div><dt>Empresas importadas</dt><dd>{total.toLocaleString("pt-BR")}</dd></div>
          {porPais.length > 0 && (
            <div>
              <dt>Por país</dt>
              <dd className="bandeiras-linha">
                {porPais.map((p) => <span key={p.pais}><Bandeira pais={obterPais(p.pais)?.codigo ?? "br"} largura={16} /> {p._count.toLocaleString("pt-BR")}</span>)}
              </dd>
            </div>
          )}
        </dl>
        <div className="acoes-linha" style={{ marginTop: 18 }}>
          <BotaoAcao acao={acaoTestarOdoo}>Testar conexão</BotaoAcao>
          <BotaoAcao acao={acaoSincronizarOdoo} className="botao botao-azul">Sincronizar agora</BotaoAcao>
        </div>
        <p className="ajuda" style={{ marginTop: 16 }}>
          A sincronização roda automaticamente todos os dias. As empresas ficam disponíveis na busca do formulário e em{" "}
          <Link href="/admin/empresas">Indústrias e distribuidores</Link>.
        </p>
      </div>
    </div>
  );
}

async function AbaPaises({ pais: codigo }: { pais?: string }) {
  const pais = obterPais(codigo ?? "br") ?? obterPais("br")!;
  const p = pais.codigo;
  const cfg = await lerConfigPais(p);
  return (
    <>
      <nav className="abas abas-sec">
        {CODIGOS_PAIS.map((c) => (
          <Link key={c} href={`?aba=paises&pais=${c}`} className={c === p ? "ativo" : ""}><Bandeira pais={c} largura={18} /> {PAISES[c].nome}</Link>
        ))}
      </nav>
      <div className="cartao" style={{ maxWidth: 820 }}>
        <h2><Bandeira pais={p} largura={22} /> {pais.nome}</h2>
        <AcaoForm acao={salvarPais} key={p}>
          <input type="hidden" name="pais" value={p} />
          <label className="check"><input type="checkbox" name="ativo" defaultChecked={cfg.ativo} /> Formulário disponível para preenchimento</label>
          <h3>Dados da Scanntech no termo</h3>
          <div className="campo"><label>Razão social</label><input name="empresaScanntech" defaultValue={cfg.empresaScanntech} /></div>
          <div className="form-linha">
            <div className="campo"><label>{PAISES[p].docEmpresa.rotulo}</label><input name="docScanntech" defaultValue={cfg.docScanntech} /></div>
            <div className="campo"><label>Cidade</label><input name="cidadeScanntech" defaultValue={cfg.cidadeScanntech} /></div>
            <div className="campo"><label>{PAISES[p].regiao.rotulo}</label><input name="estadoScanntech" defaultValue={cfg.estadoScanntech} /></div>
          </div>
          <h3>Contato e notificações</h3>
          <div className="form-linha">
            <div className="campo"><label>E-mail de contato</label><input name="contatoEmail" type="email" defaultValue={cfg.contatoEmail} /></div>
            <div className="campo"><label>Telefone de contato</label><input name="contatoTelefone" defaultValue={cfg.contatoTelefone} /></div>
          </div>
          <div className="campo">
            <label>Recebem cópia de cada termo assinado</label>
            <input name="emailsCopia" defaultValue={cfg.emailsCopia.join(", ")} placeholder="nome@scanntech.com, outro@scanntech.com" />
            <p className="ajuda" style={{ marginTop: 4 }}>Separe os e-mails por vírgula.</p>
          </div>
          <Enviar>Salvar</Enviar>
        </AcaoForm>
      </div>
    </>
  );
}

export const maxDuration = 300;
