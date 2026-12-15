import { headers } from "next/headers";
import { Papel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { urlApp } from "@/lib/ambiente";
import { fmtData } from "@/lib/eventos";
import { CODIGOS_PAIS, PAISES } from "@/lib/paises";
import { AcaoForm, Enviar } from "@/components/AcaoForm";
import { Bandeira } from "@/components/Bandeira";
import { Bloco, Cabecalho, Pilula, Vazio } from "@/components/admin/Pagina";
import { acaoTestarWebhook, alternarWebhook, criarChaveApi, criarWebhook, excluirWebhook, revogarChaveApi } from "../../acoes";

export const dynamic = "force-dynamic";

function Paises({ lista }: { lista: string[] }) {
  if (!lista.length) return <span className="sec">Todos</span>;
  return (
    <span className="bandeiras-linha">
      {lista.map((p) => <Bandeira key={p} pais={p as (typeof CODIGOS_PAIS)[number]} largura={20} titulo={PAISES[p as keyof typeof PAISES]?.nome} />)}
    </span>
  );
}

function EscolherPaises() {
  return (
    <fieldset className="escolha-paises">
      <legend>Países (deixe tudo desmarcado para todos)</legend>
      {CODIGOS_PAIS.map((c) => (
        <label key={c}><input type="checkbox" name="paises" value={c} /> <Bandeira pais={c} largura={18} /> {PAISES[c].nome}</label>
      ))}
    </fieldset>
  );
}

export default async function Api() {
  await exigirUsuario(Papel.ADMIN);
  const h = await headers();
  const base = urlApp() || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const [chaves, ganchos] = await Promise.all([
    prisma.chaveApi.findMany({ orderBy: [{ revogadaEm: { sort: "desc", nulls: "first" } }, { criadoEm: "desc" }] }),
    prisma.webhook.findMany({ orderBy: { criadoEm: "desc" } }),
  ]);
  const agora = new Date();

  return (
    <>
      <Cabecalho
        titulo="API e integrações"
        descricao="Para outros sistemas da Scanntech (como o Apps Scanntech) lerem os termos, do mesmo jeito que hoje leem o Clicksign. A API só lê: nada pode ser alterado por ela."
      />

      <Bloco titulo="Chaves de acesso" icone="chave">
        <AcaoForm acao={criarChaveApi} className="form-api">
          <div className="grade-3">
            <div className="campo"><label>Nome (quem vai usar)</label><input name="nome" placeholder="Apps Scanntech" required minLength={3} maxLength={80} /></div>
            <div className="campo">
              <label>Validade</label>
              <select name="validade" defaultValue="365"><option value="90">90 dias</option><option value="180">6 meses</option><option value="365">1 ano</option><option value="0">Sem validade</option></select>
            </div>
          </div>
          <EscolherPaises />
          <Enviar className="btn btn-pri">Criar chave</Enviar>
        </AcaoForm>

        {chaves.length ? (
          <div className="tabela-rolagem">
            <table className="tab">
              <thead><tr><th>Nome</th><th>Chave</th><th>Países</th><th>Último uso</th><th>Validade</th><th>Situação</th><th></th></tr></thead>
              <tbody>
                {chaves.map((c) => {
                  const vencida = c.expiraEm && c.expiraEm < agora;
                  return (
                    <tr key={c.id}>
                      <td><strong>{c.nome}</strong><div className="sec peq">por {c.criadoPor}, {fmtData(c.criadoEm)}</div></td>
                      <td className="mono">{c.prefixo}…</td>
                      <td><Paises lista={c.paises} /></td>
                      <td>{c.ultimoUso ? <>{fmtData(c.ultimoUso)}<div className="sec peq mono">{c.ultimoIp}</div></> : <span className="sec">nunca</span>}</td>
                      <td>{c.expiraEm ? fmtData(c.expiraEm) : "—"}</td>
                      <td>{c.revogadaEm ? <Pilula tom="vermelho">Revogada</Pilula> : vencida ? <Pilula tom="cinza">Vencida</Pilula> : <Pilula tom="verde">Ativa</Pilula>}</td>
                      <td>
                        {!c.revogadaEm && (
                          <form action={revogarChaveApi}><input type="hidden" name="id" value={c.id} /><button className="btn btn-perigo btn-p">Revogar</button></form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Vazio>Nenhuma chave criada.</Vazio>
        )}
      </Bloco>

      <Bloco titulo="Avisos automáticos (webhooks)" icone="atualizar">
        <p className="sec" style={{ marginTop: 0 }}>
          Opcional. Quando um termo for assinado ou revogado, o sistema avisa na hora o endereço cadastrado (POST com o termo em JSON),
          sem o outro sistema precisar ficar consultando.
        </p>
        <AcaoForm acao={criarWebhook} className="form-api">
          <div className="grade-3">
            <div className="campo"><label>Endereço (https://)</label><input name="url" type="url" placeholder="https://apps.scanntech.com/…" required /></div>
            <div className="campo"><label>Nome</label><input name="nome" placeholder="Apps Scanntech" required minLength={3} maxLength={80} /></div>
          </div>
          <fieldset className="escolha-paises">
            <legend>Eventos</legend>
            <label><input type="checkbox" name="eventos" value="termo.assinado" defaultChecked /> Termo assinado</label>
            <label><input type="checkbox" name="eventos" value="termo.revogado" defaultChecked /> Termo revogado</label>
          </fieldset>
          <EscolherPaises />
          <Enviar className="btn btn-pri">Criar aviso</Enviar>
        </AcaoForm>

        {ganchos.length ? (
          <div className="tabela-rolagem">
            <table className="tab">
              <thead><tr><th>Nome</th><th>Endereço</th><th>Eventos</th><th>Países</th><th>Último envio</th><th></th></tr></thead>
              <tbody>
                {ganchos.map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.nome}</strong><div>{w.ativo ? <Pilula tom="verde">Ligado</Pilula> : <Pilula tom="cinza">Desligado</Pilula>}</div></td>
                    <td className="mono quebra">{w.url}</td>
                    <td>{w.eventos.map((e) => (e === "termo.assinado" ? "assinado" : "revogado")).join(", ")}</td>
                    <td><Paises lista={w.paises} /></td>
                    <td>{w.ultimoEnvio ? <>{fmtData(w.ultimoEnvio)}<div className="sec peq">{w.ultimoStatus}</div></> : <span className="sec">nunca</span>}</td>
                    <td>
                      <div className="acoes-linha">
                        <AcaoForm acao={acaoTestarWebhook}><input type="hidden" name="id" value={w.id} /><Enviar className="btn btn-sec btn-p">Testar</Enviar></AcaoForm>
                        <form action={alternarWebhook}><input type="hidden" name="id" value={w.id} /><button className="btn btn-sec btn-p">{w.ativo ? "Desligar" : "Ligar"}</button></form>
                        <form action={excluirWebhook}><input type="hidden" name="id" value={w.id} /><button className="btn btn-perigo btn-p">Excluir</button></form>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Vazio>Nenhum aviso cadastrado.</Vazio>
        )}
      </Bloco>

      <Bloco titulo="Como usar (para quem vai integrar)" icone="textos">
        <div className="doc-api">
          <p>Envie a chave no cabeçalho <code>Authorization: Bearer &lt;chave&gt;</code> (ou <code>X-API-KEY: &lt;chave&gt;</code>). Limite: 120 requisições por minuto por chave. Toda leitura fica registrada no log de auditoria.</p>
          <table className="tab">
            <thead><tr><th>Método e caminho</th><th>O que devolve</th></tr></thead>
            <tbody>
              <tr><td className="mono">GET /api/v1/status</td><td>Confere se a chave funciona.</td></tr>
              <tr><td className="mono">GET /api/v1/termos</td><td>Lista paginada. Filtros: <code>pais</code>, <code>status</code> (ASSINADO, REVOGADO…), <code>documento</code> (CNPJ/RUT do varejo), <code>alteradoDesde</code> (data ISO, para buscar só o que mudou), <code>limit</code> (até 500) e <code>offset</code>.</td></tr>
              <tr><td className="mono">GET /api/v1/termos/&#123;id ou número&#125;</td><td>Um termo completo, com o texto aceito.</td></tr>
              <tr><td className="mono">GET /api/v1/termos/&#123;id&#125;/pdf</td><td>O PDF assinado (o mesmo do e-mail).</td></tr>
            </tbody>
          </table>
          <p>Exemplo:</p>
          <pre>{`curl -H "Authorization: Bearer sct_…" \\
  "${base}/api/v1/termos?status=ASSINADO&alteradoDesde=2026-01-01T00:00:00Z&limit=100"`}</pre>
          <p>
            Avisos automáticos chegam com o cabeçalho <code>X-Scanntech-Assinatura: t=&lt;unix&gt;,v1=&lt;hex&gt;</code>, onde
            <code> v1 = HMAC-SHA256(segredo, t + &quot;.&quot; + corpo)</code>. Confira a assinatura e recuse envios com mais de 5 minutos.
          </p>
        </div>
      </Bloco>
    </>
  );
}
