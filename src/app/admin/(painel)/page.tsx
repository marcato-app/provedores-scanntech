import Link from "next/link";
import { TermoStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { filtroTermos, ROTULO_STATUS, type Filtros } from "@/lib/consulta";
import { PAISES, CODIGOS_PAIS, obterPais } from "@/lib/paises";
import { listaEmpresas, type EmpresaEscolhida } from "@/lib/termos";

const POR_PAGINA = 25;
const fmt = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "–");

export default async function ListaTermos({ searchParams }: { searchParams: Promise<Filtros & { erro?: string }> }) {
  const f = await searchParams;
  const where = filtroTermos(f);
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

  const [termos, total, assinados, pendentes, doMes, revogados] = await Promise.all([
    prisma.termo.findMany({
      where,
      orderBy: { criadoEm: "desc" },
      skip: (pagina - 1) * POR_PAGINA,
      take: POR_PAGINA,
      select: {
        id: true, numero: true, pais: true, status: true, razaoSocial: true, docEmpresa: true, cidade: true, estado: true,
        compartilharEstoque: true, distribuidores: true, industrias: true, signatarioNome: true, signatarioEmail: true,
        criadoEm: true, assinadoEm: true,
      },
    }),
    prisma.termo.count({ where }),
    prisma.termo.count({ where: { ...where, status: TermoStatus.ASSINADO } }),
    prisma.termo.count({ where: { ...where, status: { in: [TermoStatus.RASCUNHO, TermoStatus.AGUARDANDO_CODIGO] } } }),
    prisma.termo.count({ where: { ...where, status: TermoStatus.ASSINADO, assinadoEm: { gte: inicioMes } } }),
    prisma.termo.count({ where: { ...where, status: TermoStatus.REVOGADO } }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const qs = (extra: Record<string, string | number>) => {
    const p = new URLSearchParams(Object.entries({ ...f, ...extra }).filter(([k, v]) => v !== undefined && v !== "" && k !== "erro") as [string, string][]);
    return `?${p.toString()}`;
  };

  return (
    <>
      <h1>Termos de Autorização</h1>
      {f.erro === "somente-admin" && <div className="alerta alerta-erro">Essa área é só para administradores.</div>}
      {f.erro === "nao-encontrado" && <div className="alerta alerta-erro">Termo não encontrado.</div>}
      <div className="kpis">
        <div className="kpi"><div className="valor">{assinados}</div><div className="rotulo">Assinados</div></div>
        <div className="kpi"><div className="valor">{doMes}</div><div className="rotulo">Assinados neste mês</div></div>
        <div className="kpi"><div className="valor">{pendentes}</div><div className="rotulo">Preenchidos sem assinatura</div></div>
        <div className="kpi"><div className="valor">{revogados}</div><div className="rotulo">Revogados</div></div>
      </div>

      <form className="filtros" method="get">
        <div className="campo" style={{ flex: "1 1 260px" }}>
          <label htmlFor="q">Buscar</label>
          <input id="q" name="q" defaultValue={f.q} placeholder="Nº, razão social, documento, signatário, indústria…" />
        </div>
        <div className="campo">
          <label htmlFor="pais">País</label>
          <select id="pais" name="pais" defaultValue={f.pais ?? ""}>
            <option value="">Todos</option>
            {CODIGOS_PAIS.map((c) => <option key={c} value={c}>{PAISES[c].nome}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="status">Situação</label>
          <select id="status" name="status" defaultValue={f.status ?? ""}>
            <option value="">Todas</option>
            {Object.entries(ROTULO_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <div className="campo">
          <label htmlFor="estoque">Estoque</label>
          <select id="estoque" name="estoque" defaultValue={f.estoque ?? ""}>
            <option value="">Todos</option>
            <option value="sim">Sim</option>
            <option value="nao">Não</option>
          </select>
        </div>
        <div className="campo"><label htmlFor="de">De</label><input id="de" type="date" name="de" defaultValue={f.de} /></div>
        <div className="campo"><label htmlFor="ate">Até</label><input id="ate" type="date" name="ate" defaultValue={f.ate} /></div>
        <button className="botao botao-azul">Filtrar</button>
        <Link className="botao botao-borda" href="/admin">Limpar</Link>
        <a className="botao botao-amarelo" href={`/api/admin/exportar${qs({})}`}>⬇ Exportar CSV</a>
      </form>

      <div className="tabela-wrap">
        <table className="tabela">
          <thead>
            <tr>
              <th>Nº</th><th>País</th><th>Situação</th><th>Varejo</th><th>Estoque</th><th>Distribuidores</th><th>Indústrias</th><th>Signatário</th><th>Criado</th><th>Assinado</th>
            </tr>
          </thead>
          <tbody>
            {termos.map((t) => {
              const idioma = obterPais(t.pais)?.idioma ?? "pt";
              return (
                <tr key={t.id}>
                  <td><Link href={`/admin/termos/${t.id}`}>{t.numero}</Link></td>
                  <td>{PAISES[t.pais as keyof typeof PAISES]?.bandeira} {t.pais.toUpperCase()}</td>
                  <td><span className={`selo selo-${t.status}`}>{ROTULO_STATUS[t.status]}</span></td>
                  <td><Link href={`/admin/termos/${t.id}`}>{t.razaoSocial}</Link><br /><small>{t.docEmpresa} · {t.cidade}/{t.estado}</small></td>
                  <td>{t.compartilharEstoque ? "Sim" : "Não"}</td>
                  <td>{listaEmpresas(t.distribuidores as unknown as EmpresaEscolhida[], idioma)}</td>
                  <td>{listaEmpresas(t.industrias as unknown as EmpresaEscolhida[], idioma)}</td>
                  <td>{t.signatarioNome}<br /><small>{t.signatarioEmail}</small></td>
                  <td>{fmt(t.criadoEm)}</td>
                  <td>{fmt(t.assinadoEm)}</td>
                </tr>
              );
            })}
            {!termos.length && (
              <tr><td colSpan={10} style={{ textAlign: "center", padding: 32, color: "var(--cinza-claro)" }}>Nenhum termo encontrado.</td></tr>
            )}
          </tbody>
        </table>
        <div className="paginacao">
          {total} termo(s) · página {pagina} de {paginas}
          {pagina > 1 && <Link className="botao botao-borda" href={qs({ pagina: pagina - 1 })}>←</Link>}
          {pagina < paginas && <Link className="botao botao-borda" href={qs({ pagina: pagina + 1 })}>→</Link>}
        </div>
      </div>
    </>
  );
}
