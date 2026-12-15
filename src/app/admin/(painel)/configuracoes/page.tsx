import Link from "next/link";
import { Papel } from "@prisma/client";
import { exigirUsuario } from "@/lib/acesso";
import { configParaPainel, lerConfigPais } from "@/lib/config";
import { PAISES, CODIGOS_PAIS } from "@/lib/paises";
import { AcaoForm, BotaoAcao, Enviar } from "@/components/AcaoForm";
import { acaoTestarEmail, acaoTestarOdoo, salvarCertificado, salvarConfiguracoes, salvarPais } from "../../acoes";

const ABAS = [
  ["odoo", "Odoo (API)"],
  ["email", "E-mail"],
  ["certificado", "Certificado digital"],
  ["paises", "Países"],
  ["geral", "Geral"],
] as const;

export default async function Configuracoes({ searchParams }: { searchParams: Promise<{ aba?: string }> }) {
  const u = await exigirUsuario(Papel.ADMIN);
  const aba = (await searchParams).aba ?? "odoo";
  const c = await configParaPainel();
  const v = (k: string) => c[k]?.valor ?? "";
  const segredo = (k: string) => (c[k]?.preenchido ? "•••••••• (cadastrada; deixe vazio para manter)" : "não cadastrada");

  return (
    <>
      <h1>Configurações e APIs</h1>
      <p className="ajuda">As chaves e senhas ficam criptografadas no banco e nunca aparecem de volta na tela. Toda mudança vai para o log de auditoria.</p>
      <nav className="abas">
        {ABAS.map(([id, nome]) => (
          <Link key={id} href={`?aba=${id}`} className={aba === id ? "ativo" : ""}>{nome}</Link>
        ))}
      </nav>

      {aba === "odoo" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Conexão com o Odoo</h2>
            <AcaoForm acao={salvarConfiguracoes}>
              <div className="campo"><label>Endereço</label><input name="odooUrl" defaultValue={v("odooUrl")} placeholder="https://br-odoo-crm.scanntech.com" /></div>
              <div className="form-linha">
                <div className="campo">
                  <label>Protocolo</label>
                  <select name="odooProtocolo" defaultValue={v("odooProtocolo")}>
                    <option value="json2">JSON-2 (Odoo 19+)</option>
                    <option value="jsonrpc">JSON-RPC (até o 18)</option>
                  </select>
                </div>
                <div className="campo"><label>Banco de dados</label><input name="odooBanco" defaultValue={v("odooBanco")} /></div>
              </div>
              <div className="campo"><label>Usuário (só JSON-RPC)</label><input name="odooUsuario" defaultValue={v("odooUsuario")} /></div>
              <div className="campo">
                <label>Chave de API · <small>{segredo("odooChave")}</small></label>
                <input name="odooChave" type="password" autoComplete="new-password" />
                <label className="check"><input type="checkbox" name="odooChave__apagar" /> apagar a chave atual</label>
              </div>
              <h3>De onde vêm as empresas</h3>
              <div className="form-linha">
                <div className="campo"><label>Modelo</label><input name="odooModelo" defaultValue={v("odooModelo")} /></div>
                <div className="campo"><label>Campo do nome</label><input name="odooCampoNome" defaultValue={v("odooCampoNome")} /></div>
                <div className="campo"><label>Campo do documento</label><input name="odooCampoDoc" defaultValue={v("odooCampoDoc")} /></div>
              </div>
              <div className="campo">
                <label>Filtro das indústrias (domínio Odoo em JSON; {"{pais}"} vira BR, MX…)</label>
                <textarea name="odooDominioIndustria" rows={3} defaultValue={v("odooDominioIndustria")} />
              </div>
              <div className="campo">
                <label>Filtro dos distribuidores</label>
                <textarea name="odooDominioDistribuidor" rows={3} defaultValue={v("odooDominioDistribuidor")} />
              </div>
              <Enviar>Salvar</Enviar>
            </AcaoForm>
          </div>
          <div className="cartao">
            <h2>Testar e sincronizar</h2>
            <p className="ajuda">Salve antes de testar.</p>
            <BotaoAcao acao={acaoTestarOdoo}>Testar conexão</BotaoAcao>
            <p className="ajuda" style={{ marginTop: 16 }}>
              A sincronização automática roda pela rotina agendada (<code>GET /api/cron/odoo-sync</code> com o
              <code> CRON_SECRET</code>). Para rodar agora, use a tela <Link href="/admin/empresas">Indústrias e distribuidores</Link>.
            </p>
          </div>
        </div>
      )}

      {aba === "email" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Servidor de e-mail (SMTP)</h2>
            <p className="ajuda">Vazio = usa as variáveis SMTP_* do servidor. Sem nenhum SMTP, os e-mails são gravados em arquivo (modo de teste).</p>
            <AcaoForm acao={salvarConfiguracoes}>
              <div className="form-linha">
                <div className="campo"><label>Servidor</label><input name="smtpHost" defaultValue={v("smtpHost")} placeholder="smtp.office365.com" /></div>
                <div className="campo"><label>Porta</label><input name="smtpPorta" defaultValue={v("smtpPorta")} /></div>
              </div>
              <div className="campo"><label>Usuário</label><input name="smtpUsuario" defaultValue={v("smtpUsuario")} autoComplete="off" /></div>
              <div className="campo">
                <label>Senha · <small>{segredo("smtpSenha")}</small></label>
                <input name="smtpSenha" type="password" autoComplete="new-password" />
                <label className="check"><input type="checkbox" name="smtpSenha__apagar" /> apagar a senha atual</label>
              </div>
              <div className="campo"><label>Remetente</label><input name="smtpRemetente" defaultValue={v("smtpRemetente")} placeholder="Scanntech <nao-responda@scanntech.com>" /></div>
              <Enviar>Salvar</Enviar>
            </AcaoForm>
          </div>
          <div className="cartao">
            <h2>Enviar e-mail de teste</h2>
            <AcaoForm acao={acaoTestarEmail}>
              <div className="campo"><label>Para</label><input name="para" defaultValue={u.email} /></div>
              <Enviar className="botao botao-borda">Enviar teste</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}

      {aba === "certificado" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Selo digital do PDF</h2>
            <p>
              Com um certificado <strong>e-CNPJ ICP-Brasil (A1, arquivo .pfx/.p12)</strong> da Scanntech, todo PDF assinado sai
              selado digitalmente (PAdES). Qualquer alteração no arquivo passa a aparecer no Adobe Reader e no validador do
              ITI (validar.iti.gov.br). Sem certificado, os PDFs continuam válidos pelo hash e pelo log, só sem o selo.
            </p>
            <div className={`alerta ${c.certificadoP12?.preenchido ? "alerta-ok" : "alerta-aviso"}`}>
              {c.certificadoP12?.preenchido ? `Certificado cadastrado: ${v("certificadoNome")}` : "Nenhum certificado cadastrado."}
            </div>
            <AcaoForm acao={salvarCertificado}>
              <div className="campo"><label>Arquivo .pfx ou .p12</label><input type="file" name="arquivo" accept=".pfx,.p12,application/x-pkcs12" /></div>
              <div className="campo"><label>Senha do certificado</label><input type="password" name="senha" autoComplete="new-password" /></div>
              {c.certificadoP12?.preenchido && <label className="check"><input type="checkbox" name="remover" /> remover o certificado atual</label>}
              <Enviar>Salvar certificado</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}

      {aba === "paises" && (
        <div className="detalhe-grade">
          {await Promise.all(
            CODIGOS_PAIS.map(async (p) => {
              const cfg = await lerConfigPais(p);
              return (
                <div className="cartao" key={p}>
                  <h2>{PAISES[p].bandeira} {PAISES[p].nome} <small style={{ fontSize: "0.8rem", color: "var(--cinza-claro)" }}>/{p}</small></h2>
                  <AcaoForm acao={salvarPais}>
                    <input type="hidden" name="pais" value={p} />
                    <label className="check"><input type="checkbox" name="ativo" defaultChecked={cfg.ativo} /> Formulário ativo</label>
                    <div className="campo"><label>Empresa Scanntech no termo</label><input name="empresaScanntech" defaultValue={cfg.empresaScanntech} /></div>
                    <div className="form-linha">
                      <div className="campo"><label>Documento da Scanntech</label><input name="docScanntech" defaultValue={cfg.docScanntech} /></div>
                      <div className="campo"><label>Cidade</label><input name="cidadeScanntech" defaultValue={cfg.cidadeScanntech} /></div>
                      <div className="campo"><label>{PAISES[p].regiao.rotulo}</label><input name="estadoScanntech" defaultValue={cfg.estadoScanntech} /></div>
                    </div>
                    <div className="campo">
                      <label>Recebem cópia do PDF assinado (separe por vírgula)</label>
                      <input name="emailsCopia" defaultValue={cfg.emailsCopia.join(", ")} placeholder="termos@scanntech.com" />
                    </div>
                    <div className="form-linha">
                      <div className="campo"><label>Contato: e-mail</label><input name="contatoEmail" defaultValue={cfg.contatoEmail} /></div>
                      <div className="campo"><label>Contato: telefone</label><input name="contatoTelefone" defaultValue={cfg.contatoTelefone} /></div>
                    </div>
                    <Enviar>Salvar {PAISES[p].nome}</Enviar>
                  </AcaoForm>
                </div>
              );
            }),
          )}
        </div>
      )}

      {aba === "geral" && (
        <div className="detalhe-grade">
          <div className="cartao">
            <h2>Geral</h2>
            <AcaoForm acao={salvarConfiguracoes}>
              <div className="campo">
                <label>Prazo para assinar depois de preencher (dias)</label>
                <input name="validadeDias" defaultValue={v("validadeDias")} inputMode="numeric" />
              </div>
              <Enviar>Salvar</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}
    </>
  );
}
