import Link from "next/link";
import { prisma } from "@/lib/db";
import { BotaoAcao } from "@/components/AcaoForm";
import { verificarLog } from "../../acoes";

const POR_PAGINA = 50;
const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" });

export default async function Auditoria({ searchParams }: { searchParams: Promise<{ tipo?: string; ator?: string; pagina?: string }> }) {
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const where = {
    ...(f.tipo ? { tipo: { startsWith: f.tipo } } : {}),
    ...(f.ator ? { ator: { contains: f.ator, mode: "insensitive" as const } } : {}),
  };
  const [eventos, total, tipos] = await Promise.all([
    prisma.eventoAuditoria.findMany({ where, orderBy: { id: "desc" }, skip: (pagina - 1) * POR_PAGINA, take: POR_PAGINA, include: { termo: { select: { numero: true } } } }),
    prisma.eventoAuditoria.count({ where }),
    prisma.eventoAuditoria.groupBy({ by: ["tipo"], _count: true, orderBy: { tipo: "asc" } }),
  ]);
  const qs = (p: number) => `?${new URLSearchParams({ ...(f.tipo ? { tipo: f.tipo } : {}), ...(f.ator ? { ator: f.ator } : {}), pagina: String(p) })}`;

  return (
    <>
      <h1>Log de auditoria</h1>
      <p style={{ maxWidth: 760 }}>
        Tudo o que acontece fica registrado aqui: preenchimentos, códigos enviados, assinaturas, e-mails, consultas e
        mudanças de configuração. Cada evento guarda o hash do anterior. Se alguém alterar ou apagar uma linha direto no
        banco, a verificação abaixo aponta onde.
      </p>
      <div className="secao"><BotaoAcao acao={verificarLog} className="botao botao-azul">Verificar integridade do log</BotaoAcao></div>
      <form className="filtros" method="get">
        <div className="campo">
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={f.tipo ?? ""}>
            <option value="">Todos</option>
            {tipos.map((t) => <option key={t.tipo} value={t.tipo}>{t.tipo} ({t._count})</option>)}
          </select>
        </div>
        <div className="campo"><label htmlFor="ator">Quem</label><input id="ator" name="ator" defaultValue={f.ator} /></div>
        <button className="botao botao-azul">Filtrar</button>
      </form>
      <div className="tabela-wrap">
        <table className="tabela">
          <thead><tr><th>#</th><th>Quando</th><th>Tipo</th><th>Termo</th><th>Quem</th><th>IP</th><th>Detalhes</th><th>Hash</th></tr></thead>
          <tbody>
            {eventos.map((e) => (
              <tr key={e.id.toString()}>
                <td>{e.id.toString()}</td>
                <td style={{ whiteSpace: "nowrap" }}>{fmt(e.criadoEm)}</td>
                <td><code>{e.tipo}</code></td>
                <td>{e.termoId ? <Link href={`/admin/termos/${e.termoId}`}>{e.termo?.numero}</Link> : "–"}</td>
                <td>{e.ator}</td>
                <td>{e.ip ?? "–"}</td>
                <td style={{ maxWidth: 380 }}><code style={{ fontSize: "0.72rem", wordBreak: "break-all" }}>{JSON.stringify(e.dados).slice(0, 300)}</code></td>
                <td><code style={{ fontSize: "0.7rem" }}>{e.hash.slice(0, 12)}…</code></td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="paginacao">
          {total} evento(s)
          {pagina > 1 && <Link className="botao botao-borda" href={qs(pagina - 1)}>←</Link>}
          {pagina * POR_PAGINA < total && <Link className="botao botao-borda" href={qs(pagina + 1)}>→</Link>}
        </div>
      </div>
    </>
  );
}
