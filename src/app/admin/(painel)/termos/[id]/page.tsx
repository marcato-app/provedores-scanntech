import Link from "next/link";
import { notFound } from "next/navigation";
import { Papel, TermoStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { registrarEvento } from "@/lib/auditoria";
import { origemDaRequisicao } from "@/lib/requisicao";
import { ROTULO_STATUS } from "@/lib/consulta";
import { PAISES, obterPais } from "@/lib/paises";
import { paraHtml } from "@/lib/modelo";
import type { EmpresaEscolhida } from "@/lib/termos";
import { AcaoForm, Enviar } from "@/components/AcaoForm";
import { reenviarPdf, revogarTermo } from "../../../acoes";

const fmt = (d: Date | null | undefined) =>
  d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" }) : "–";

export default async function DetalheTermo({ params }: { params: Promise<{ id: string }> }) {
  const u = await exigirUsuario();
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const t = await prisma.termo.findUnique({
    where: { id },
    include: { modelo: { select: { versao: true, pais: true } }, eventos: { orderBy: { id: "asc" } } },
  });
  if (!t) notFound();
  const pais = obterPais(t.pais)!;
  // quem consulta também fica registrado
  await registrarEvento({ termoId: id, tipo: "admin.consultou", ator: u.email, dados: {}, ...(await origemDaRequisicao()) });

  const empresas = (v: unknown) => v as EmpresaEscolhida[];
  const geo = t.assinaturaGeo as { lat: number; lng: number } | null;

  return (
    <>
      <p><Link href="/admin">← Termos</Link></p>
      <h1>
        Termo nº {t.numero} · {t.razaoSocial} <span className={`selo selo-${t.status}`}>{ROTULO_STATUS[t.status]}</span>
      </h1>
      {t.status === TermoStatus.REVOGADO && (
        <div className="alerta alerta-erro">Revogado em {fmt(t.revogadoEm)} por {t.revogadoPor}: {t.motivoRevogacao}</div>
      )}
      {t.status === TermoStatus.ASSINADO && (
        <div className="secao" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="botao botao-azul" href={`/api/admin/termos/${t.id}/pdf`}>⬇ Baixar PDF assinado</a>
        </div>
      )}

      <div className="detalhe-grade">
        <div className="cartao">
          <h2>Varejo</h2>
          <dl className="dados">
            <dt>País</dt><dd>{PAISES[pais.codigo].bandeira} {pais.nome}</dd>
            <dt>Razão social</dt><dd>{t.razaoSocial}</dd>
            <dt>{pais.docEmpresa.rotulo}</dt><dd>{t.docEmpresa}</dd>
            <dt>Cidade / {pais.regiao.rotulo}</dt><dd>{t.cidade} / {t.estado}</dd>
            <dt>Compartilhar estoque</dt><dd>{t.compartilharEstoque ? "Sim" : "Não"}</dd>
          </dl>
          <h3 style={{ marginTop: 18 }}>Distribuidores</h3>
          <EmpresasLista lista={empresas(t.distribuidores)} />
          <h3 style={{ marginTop: 12 }}>Indústrias</h3>
          <EmpresasLista lista={empresas(t.industrias)} />
        </div>
        <div className="cartao">
          <h2>Assinatura</h2>
          <dl className="dados">
            <dt>Signatário</dt><dd>{t.signatarioNome} · {t.signatarioCargo}</dd>
            <dt>{pais.docPessoa.rotulo}</dt><dd>{t.signatarioDoc}</dd>
            <dt>E-mail</dt><dd>{t.signatarioEmail}</dd>
            {t.signatarioTelefone && (<><dt>Telefone</dt><dd>{t.signatarioTelefone}</dd></>)}
            <dt>Preenchido em</dt><dd>{fmt(t.criadoEm)}</dd>
            <dt>Assinado em</dt><dd>{fmt(t.assinadoEm)}</dd>
            <dt>IP / navegador</dt><dd>{t.assinaturaIp ?? "–"}<br /><small>{t.assinaturaUserAgent ?? ""}</small></dd>
            <dt>Localização</dt>
            <dd>{geo ? <a href={`https://www.openstreetmap.org/?mlat=${geo.lat}&mlon=${geo.lng}#map=16/${geo.lat}/${geo.lng}`} target="_blank" rel="noreferrer">{geo.lat}, {geo.lng}</a> : "Não compartilhada"}</dd>
            <dt>Modelo do termo</dt><dd>{t.modelo.pais.toUpperCase()} v{t.modelo.versao} · hash do texto {t.textoHash.slice(0, 16)}…</dd>
            <dt>Hash do documento original</dt><dd className="hash">{t.hashOriginal ?? "–"}</dd>
            <dt>Hash do arquivo final</dt><dd className="hash">{t.hashFinal ?? "–"}</dd>
            <dt>Selado com certificado</dt><dd>{t.seladoComCertificado ? "Sim (PAdES)" : "Não"}</dd>
            <dt>Prazo para assinar</dt><dd>{fmt(t.expiraEm)}</dd>
          </dl>
        </div>
      </div>

      {t.status === TermoStatus.ASSINADO && (
        <div className="detalhe-grade" style={{ marginTop: 16 }}>
          <div className="cartao">
            <h3>Reenviar PDF por e-mail</h3>
            <AcaoForm acao={reenviarPdf}>
              <input type="hidden" name="id" value={t.id} />
              <div className="campo">
                <label htmlFor="para">Para (vazio = signatário e cópias do país)</label>
                <input id="para" name="para" placeholder="email@empresa.com, outro@scanntech.com" />
              </div>
              <Enviar>Enviar</Enviar>
            </AcaoForm>
          </div>
          {u.papel === Papel.ADMIN && (
            <div className="cartao">
              <h3>Revogar termo</h3>
              <p className="ajuda">Use quando o varejo pedir para cancelar. O termo continua no histórico, marcado como revogado.</p>
              <AcaoForm acao={revogarTermo} confirmar="Revogar este termo? Essa ação fica registrada no log.">
                <input type="hidden" name="id" value={t.id} />
                <div className="campo">
                  <label htmlFor="motivo">Motivo</label>
                  <input id="motivo" name="motivo" required minLength={5} />
                </div>
                <Enviar className="botao botao-perigo">Revogar</Enviar>
              </AcaoForm>
            </div>
          )}
        </div>
      )}

      <div className="detalhe-grade" style={{ marginTop: 16 }}>
        <div className="cartao">
          <h2>Log deste termo</h2>
          <ul className="linha-tempo">
            {t.eventos.map((e) => (
              <li key={e.id.toString()}>
                <div className="quando">{fmt(e.criadoEm)} · {e.ator}{e.ip ? ` · IP ${e.ip}` : ""}</div>
                <strong>{e.tipo}</strong>
                {Object.keys(e.dados as object).length > 0 && <pre>{JSON.stringify(e.dados, null, 1)}</pre>}
              </li>
            ))}
          </ul>
        </div>
        <div className="cartao">
          <h2>Texto aceito</h2>
          <div className="termo-texto" style={{ maxHeight: 640 }} dangerouslySetInnerHTML={{ __html: paraHtml(t.textoRenderizado) }} />
        </div>
      </div>
    </>
  );
}

function EmpresasLista({ lista }: { lista: EmpresaEscolhida[] }) {
  if (!lista.length) return <p>Nenhum</p>;
  return (
    <ul style={{ paddingLeft: 18, margin: 0 }}>
      {lista.map((e, i) => (
        <li key={i}>
          {e.nome} {e.doc && <small>· {e.doc}</small>}{" "}
          {e.manual ? <span className="selo selo-RASCUNHO">digitado à mão</span> : e.odooId ? <small>· Odoo #{e.odooId}</small> : null}
        </li>
      ))}
    </ul>
  );
}
