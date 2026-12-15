import { notFound } from "next/navigation";
import { Papel, TermoStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { registrarEvento } from "@/lib/auditoria";
import { origemDaRequisicao } from "@/lib/requisicao";
import { PAISES, obterPais } from "@/lib/paises";
import { paraHtml } from "@/lib/modelo";
import { fmtData, infoEvento, navegadorCurto, nomeAtor, resumoEvento } from "@/lib/eventos";
import type { EmpresaEscolhida } from "@/lib/termos";
import { AcaoForm, Enviar } from "@/components/AcaoForm";
import { Icone } from "@/components/admin/Icone";
import { Bandeira } from "@/components/Bandeira";
import { Bloco, Cabecalho, Pilula, Status } from "@/components/admin/Pagina";
import { reenviarPdf, revogarTermo } from "../../../acoes";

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

  const industrias = t.industrias as unknown as EmpresaEscolhida[];
  const distribuidores = t.distribuidores as unknown as EmpresaEscolhida[];
  const geo = t.assinaturaGeo as { lat: number; lng: number; precisao?: number } | null;
  const assinado = t.status === TermoStatus.ASSINADO || t.status === TermoStatus.REVOGADO;
  // consultas no painel e leituras pela API ficam no log de auditoria, não na linha do tempo
  const eventos = t.eventos.filter((e) => e.tipo !== "admin.consultou" && e.tipo !== "api.consulta");

  return (
    <>
      <Cabecalho
        voltar={{ href: "/admin", rotulo: "Termos" }}
        titulo={t.razaoSocial}
        descricao={
          <span className="meta-linha">
            <span>Termo #{t.numero}</span>
            <span><Bandeira pais={pais.codigo} largura={18} /> {pais.nome}</span>
            <span>{pais.docEmpresa.rotulo} {t.docEmpresa}</span>
            <Status s={t.status} />
          </span>
        }
        acoes={
          assinado && (
            <a className="btn btn-pri" href={`/api/admin/termos/${t.id}/pdf`}><Icone nome="baixar" tamanho={16} /> Baixar PDF</a>
          )
        }
      />

      {t.status === TermoStatus.REVOGADO && (
        <div className="alerta alerta-erro">
          <strong>Revogado</strong> em {fmtData(t.revogadoEm)} por {t.revogadoPor}. Motivo: {t.motivoRevogacao}
        </div>
      )}
      {!assinado && (
        <div className="alerta alerta-aviso">
          Ainda não assinado. O link para assinar vale até {fmtData(t.expiraEm)}.
        </div>
      )}

      <div className="detalhe">
        <div className="detalhe-principal">
          <Bloco titulo="Varejo" icone="loja">
            <dl className="defs">
              <div><dt>Razão social</dt><dd>{t.razaoSocial}</dd></div>
              <div><dt>{pais.docEmpresa.rotulo}</dt><dd>{t.docEmpresa}</dd></div>
              <div><dt>Cidade</dt><dd>{t.cidade} / {t.estado}</dd></div>
              <div><dt>Compartilha estoque</dt><dd>{t.compartilharEstoque ? <Pilula tom="azul">Sim</Pilula> : "Não"}</dd></div>
            </dl>
          </Bloco>

          <Bloco titulo="Quem pode receber os dados" icone="empresas">
            <div className="grupo-emp">
              <h3>Indústrias <span>{industrias.length}</span></h3>
              <ListaEmpresas lista={industrias} />
            </div>
            <div className="grupo-emp">
              <h3>Distribuidores <span>{distribuidores.length}</span></h3>
              <ListaEmpresas lista={distribuidores} />
            </div>
          </Bloco>

          <Bloco titulo="Signatário" icone="pessoa">
            <dl className="defs">
              <div><dt>Nome</dt><dd>{t.signatarioNome}</dd></div>
              <div><dt>Cargo</dt><dd>{t.signatarioCargo || "–"}</dd></div>
              <div><dt>{pais.docPessoa.rotulo}</dt><dd>{t.signatarioDoc}</dd></div>
              <div><dt>E-mail</dt><dd>{t.signatarioEmail}</dd></div>
              {t.signatarioTelefone && <div><dt>Telefone</dt><dd>{t.signatarioTelefone}</dd></div>}
            </dl>
          </Bloco>

          <details className="bloco recolhivel">
            <summary>
              <span><Icone nome="termos" tamanho={17} /> Texto que foi aceito</span>
              <small>Versão {t.modelo.versao}</small>
            </summary>
            <div className="bloco-corpo">
              <div className="termo-texto" dangerouslySetInnerHTML={{ __html: paraHtml(t.textoRenderizado) }} />
            </div>
          </details>
        </div>

        <div className="detalhe-lado">
          <Bloco titulo="Assinatura" icone="log">
            <ul className="evid">
              <li><Icone nome="calendario" tamanho={16} /><div><span>Assinado em</span><strong>{fmtData(t.assinadoEm, true)}</strong></div></li>
              <li><Icone nome="email" tamanho={16} /><div><span>Confirmado por código no e-mail</span><strong>{t.signatarioEmail}</strong></div></li>
              <li><Icone nome="tela" tamanho={16} /><div><span>IP e navegador</span><strong>{t.assinaturaIp ?? "–"} · {navegadorCurto(t.assinaturaUserAgent)}</strong></div></li>
              <li>
                <Icone nome="local" tamanho={16} />
                <div>
                  <span>Localização</span>
                  <strong>
                    {geo ? (
                      <a href={`https://www.openstreetmap.org/?mlat=${geo.lat}&mlon=${geo.lng}#map=16/${geo.lat}/${geo.lng}`} target="_blank" rel="noreferrer">
                        Ver no mapa
                      </a>
                    ) : "Não compartilhada"}
                  </strong>
                </div>
              </li>
              <li><Icone nome="ok" tamanho={16} /><div><span>Selo digital no PDF</span><strong>{t.seladoComCertificado ? "Sim (PAdES)" : "Não"}</strong></div></li>
            </ul>
            <details className="tecnico">
              <summary>Detalhes técnicos</summary>
              <dl>
                <dt>Hash do PDF final (SHA-256)</dt><dd className="mono">{t.hashFinal ?? "–"}</dd>
                <dt>Hash do documento original</dt><dd className="mono">{t.hashOriginal ?? "–"}</dd>
                <dt>Hash do texto aceito</dt><dd className="mono">{t.textoHash}</dd>
                <dt>Navegador completo</dt><dd className="mono">{t.assinaturaUserAgent ?? "–"}</dd>
                {geo && <><dt>Coordenadas</dt><dd className="mono">{geo.lat}, {geo.lng}{geo.precisao ? ` (±${Math.round(geo.precisao)} m)` : ""}</dd></>}
                <dt>Preenchido em</dt><dd>{fmtData(t.criadoEm, true)}</dd>
              </dl>
            </details>
          </Bloco>

          <Bloco titulo="Linha do tempo" icone="relogio">
            <ol className="tempo">
              {eventos.map((e) => {
                const i = infoEvento(e.tipo);
                const resumo = resumoEvento(e.tipo, e.dados);
                return (
                  <li key={e.id.toString()} className={`tom-${i.tom}`}>
                    <span className="tempo-ico"><Icone nome={i.icone} tamanho={13} /></span>
                    <div>
                      <strong>{i.rotulo}</strong>
                      <span className="sec">{fmtData(e.criadoEm, true)} · {nomeAtor(e.ator)}</span>
                      {resumo && <span className="sec">{resumo}</span>}
                    </div>
                  </li>
                );
              })}
            </ol>
            <a className="btn-link-azul" href={`/admin/auditoria?termo=${t.numero}`}>Ver registro completo no log de auditoria</a>
          </Bloco>

          {t.status === TermoStatus.ASSINADO && (
            <Bloco titulo="Ações" icone="config">
              <AcaoForm acao={reenviarPdf}>
                <input type="hidden" name="id" value={t.id} />
                <label className="rot" htmlFor="para">Reenviar o PDF por e-mail</label>
                <p className="sec" style={{ margin: "0 0 8px", fontSize: "0.8rem" }}>Sem preencher, vai para o signatário e para os destinatários de cópia do país.</p>
                <input id="para" name="para" className="inp" placeholder="Opcional: outro e-mail" />
                <Enviar className="btn btn-sec btn-cheio"><Icone nome="email" tamanho={15} /> Reenviar PDF</Enviar>
              </AcaoForm>
              {u.papel === Papel.ADMIN && (
                <details className="perigo">
                  <summary><Icone nome="proibido" tamanho={15} /> Revogar este termo</summary>
                  <p className="sec">Use quando o varejo pedir o cancelamento. O termo continua no histórico, marcado como revogado.</p>
                  <AcaoForm acao={revogarTermo} confirmar="Revogar este termo? Essa ação fica registrada no log.">
                    <input type="hidden" name="id" value={t.id} />
                    <label className="rot" htmlFor="motivo">Motivo</label>
                    <input id="motivo" name="motivo" className="inp" required minLength={5} />
                    <Enviar className="btn btn-perigo btn-cheio">Revogar</Enviar>
                  </AcaoForm>
                </details>
              )}
            </Bloco>
          )}
        </div>
      </div>
    </>
  );
}

function ListaEmpresas({ lista }: { lista: EmpresaEscolhida[] }) {
  if (!lista.length) return <p className="sec" style={{ margin: 0 }}>Nenhum</p>;
  return (
    <ul className="emp">
      {lista.map((e, i) => (
        <li key={i}>
          <div>
            <strong>{e.nome}</strong>
            {e.doc && <span className="sec">{e.doc}</span>}
          </div>
          {e.manual ? <Pilula tom="amarelo">Informado pelo varejo</Pilula> : e.odooId ? <Pilula tom="verde">Cadastro Odoo</Pilula> : null}
        </li>
      ))}
    </ul>
  );
}

export const dynamic = "force-dynamic";
