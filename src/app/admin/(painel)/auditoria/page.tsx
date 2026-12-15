import Link from "next/link";
import { prisma } from "@/lib/db";
import { BotaoAcao } from "@/components/AcaoForm";
import { Icone } from "@/components/admin/Icone";
import { Cabecalho } from "@/components/admin/Pagina";
import { fmtData, infoEvento, nomeAtor, resumoEvento } from "@/lib/eventos";
import { verificarLog } from "../../acoes";

const POR_PAGINA = 50;

export default async function Auditoria({ searchParams }: { searchParams: Promise<{ tipo?: string; ator?: string; termo?: string; pagina?: string }> }) {
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const where = {
    ...(f.tipo ? { tipo: { startsWith: f.tipo } } : {}),
    ...(f.ator ? { ator: { contains: f.ator, mode: "insensitive" as const } } : {}),
    ...(f.termo && /^\d+$/.test(f.termo) ? { termo: { numero: Number(f.termo) } } : {}),
  };
  const [eventos, total, tipos] = await Promise.all([
    prisma.eventoAuditoria.findMany({ where, orderBy: { id: "desc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA, include: { termo: { select: { numero: true } } } }),
    prisma.eventoAuditoria.count({ where }),
    prisma.eventoAuditoria.groupBy({ by: ["tipo"], _count: true, orderBy: { tipo: "asc" } }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const qs = (p: number) => `?${new URLSearchParams({ ...(f.tipo ? { tipo: f.tipo } : {}), ...(f.ator ? { ator: f.ator } : {}), ...(f.termo ? { termo: f.termo } : {}), pagina: String(p) })}`;

  return (
    <>
      <Cabecalho
        titulo="Log de auditoria"
        descricao="Registro permanente de todas as ações: preenchimentos, confirmações, assinaturas, envios, consultas e alterações de configuração. Os registros são encadeados e não podem ser alterados; a verificação de integridade confirma isso."
        acoes={<BotaoAcao acao={verificarLog} className="btn btn-pri">Verificar integridade</BotaoAcao>}
      />

      <form className="busca-barra" method="get">
        <div className="busca-campo">
          <Icone nome="pessoa" tamanho={16} />
          <input name="ator" defaultValue={f.ator} placeholder="Buscar por usuário ou e-mail" aria-label="Usuário" />
        </div>
        <select name="tipo" defaultValue={f.tipo ?? ""} className="sel" aria-label="Tipo">
          <option value="">Todos os tipos</option>
          {tipos.map((t) => <option key={t.tipo} value={t.tipo}>{infoEvento(t.tipo).rotulo} ({t._count})</option>)}
        </select>
        {f.termo && <input type="hidden" name="termo" value={f.termo} />}
        <button className="btn btn-pri">Filtrar</button>
        {(f.tipo || f.ator || f.termo) && <Link className="btn btn-link" href="/admin/auditoria">Limpar</Link>}
      </form>

      <section className="bloco">
        <div className="lista-info"><strong>{total.toLocaleString("pt-BR")}</strong> registros{f.termo && <> do termo #{f.termo}</>}</div>
        <table className="tab tab-log">
          <thead><tr><th>Quando</th><th>Evento</th><th>Termo</th><th>Usuário</th><th>Detalhes</th><th>IP</th></tr></thead>
          <tbody>
            {eventos.map((e) => {
              const i = infoEvento(e.tipo);
              const dados = e.dados as Record<string, unknown>;
              return (
                <tr key={e.id.toString()} className={`tom-${i.tom}`}>
                  <td className="sec" style={{ whiteSpace: "nowrap" }}>{fmtData(e.criadoEm, true)}</td>
                  <td><span className="ev-tipo"><span className="tempo-ico"><Icone nome={i.icone} tamanho={12} /></span>{i.rotulo}</span></td>
                  <td data-r="Termo">{e.termoId ? <Link href={`/admin/termos/${e.termoId}`}>#{e.termo?.numero}</Link> : "–"}</td>
                  <td data-r="Usuário" style={{ wordBreak: "break-all" }}>{nomeAtor(e.ator)}</td>
                  <td data-r="Detalhes" className="sec">
                    {resumoEvento(e.tipo, dados) ?? ""}
                    <details className="tecnico">
                      <summary>Registro técnico</summary>
                      <pre>{JSON.stringify({ tipo: e.tipo, ...dados }, null, 1)}</pre>
                      <div className="mono sec" style={{ marginTop: 4 }}>registro #{e.id.toString()} · hash {e.hash.slice(0, 16)}…</div>
                    </details>
                  </td>
                  <td data-r="IP" className="sec">{e.ip ?? "–"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!eventos.length && <div className="vazio">Nenhum registro.</div>}
        {paginas > 1 && (
          <div className="paginacao">
            <span>Página {pagina} de {paginas}</span>
            {pagina > 1 && <Link className="btn btn-sec btn-p" href={qs(pagina - 1)}>Anterior</Link>}
            {pagina < paginas && <Link className="btn btn-sec btn-p" href={qs(pagina + 1)}>Próxima</Link>}
          </div>
        )}
      </section>
    </>
  );
}
