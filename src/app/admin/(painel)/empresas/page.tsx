import Link from "next/link";
import { Papel, TipoEmpresa } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { PAISES, CODIGOS_PAIS } from "@/lib/paises";
import { Pilula } from "@/components/admin/Pagina";
import { AcaoForm, BotaoAcao, Enviar } from "@/components/AcaoForm";
import { acaoSincronizarOdoo, adicionarEmpresa, alternarEmpresa } from "../../acoes";

export default async function Empresas({ searchParams }: { searchParams: Promise<{ pais?: string; tipo?: string; q?: string; pagina?: string }> }) {
  const u = await exigirUsuario();
  const admin = u.papel === Papel.ADMIN;
  const f = await searchParams;
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const where = {
    ...(f.pais ? { pais: f.pais } : {}),
    ...(f.tipo === "INDUSTRIA" || f.tipo === "DISTRIBUIDOR" ? { tipo: f.tipo as TipoEmpresa } : {}),
    ...(f.q ? { OR: [{ nome: { contains: f.q, mode: "insensitive" as const } }, { doc: { contains: f.q } }] } : {}),
  };
  const [empresas, total, porOrigem] = await Promise.all([
    prisma.empresa.findMany({ where, orderBy: [{ pais: "asc" }, { nome: "asc" }], skip: (pagina - 1) * 50, take: 50 }),
    prisma.empresa.count({ where }),
    prisma.empresa.groupBy({ by: ["origem"], _count: true }),
  ]);
  const qs = (p: number) => `?${new URLSearchParams({ ...(f as Record<string, string>), pagina: String(p) })}`;

  return (
    <>
      <h1>Indústrias e distribuidores</h1>
      <p style={{ maxWidth: 760 }}>
        É esta lista que aparece quando o varejo começa a digitar no formulário. Ela vem do Odoo (sincronização automática
        pela rotina agendada ou pelo botão abaixo). {porOrigem.map((o) => `${o._count} de origem "${o.origem}"`).join(" · ")}
      </p>
      {admin && (
        <div className="detalhe-grade secao">
          <div className="cartao">
            <h3>Sincronizar com o Odoo</h3>
            <p className="ajuda">Traz todas as indústrias e distribuidores dos 7 países usando os filtros de Configurações → Odoo.</p>
            <BotaoAcao acao={acaoSincronizarOdoo} className="botao botao-azul">Sincronizar agora</BotaoAcao>
          </div>
          <div className="cartao">
            <h3>Adicionar manualmente</h3>
            <AcaoForm acao={adicionarEmpresa}>
              <div className="form-linha">
                <div className="campo"><label>País</label><select name="pais">{CODIGOS_PAIS.map((c) => <option key={c} value={c}>{PAISES[c].nome}</option>)}</select></div>
                <div className="campo"><label>Tipo</label><select name="tipo"><option value="INDUSTRIA">Indústria</option><option value="DISTRIBUIDOR">Distribuidor</option></select></div>
              </div>
              <div className="form-linha">
                <div className="campo"><label>Nome</label><input name="nome" required /></div>
                <div className="campo"><label>Documento</label><input name="doc" /></div>
              </div>
              <Enviar>Adicionar</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}
      <form className="filtros" method="get">
        <div className="campo"><label htmlFor="q">Buscar</label><input id="q" name="q" defaultValue={f.q} /></div>
        <div className="campo">
          <label htmlFor="pais">País</label>
          <select id="pais" name="pais" defaultValue={f.pais ?? ""}><option value="">Todos</option>{CODIGOS_PAIS.map((c) => <option key={c} value={c}>{PAISES[c].nome}</option>)}</select>
        </div>
        <div className="campo">
          <label htmlFor="tipo">Tipo</label>
          <select id="tipo" name="tipo" defaultValue={f.tipo ?? ""}><option value="">Todos</option><option value="INDUSTRIA">Indústria</option><option value="DISTRIBUIDOR">Distribuidor</option></select>
        </div>
        <button className="botao botao-azul">Filtrar</button>
      </form>
      <div className="tabela-wrap">
        <table className="tabela">
          <thead><tr><th>País</th><th>Tipo</th><th>Nome</th><th>Documento</th><th>Odoo</th><th>Origem</th><th>Situação</th>{admin && <th></th>}</tr></thead>
          <tbody>
            {empresas.map((e) => (
              <tr key={e.id}>
                <td>{e.pais.toUpperCase()}</td>
                <td>{e.tipo === "INDUSTRIA" ? "Indústria" : "Distribuidor"}</td>
                <td style={{ fontWeight: 600 }}>{e.nome}</td>
                <td style={{ whiteSpace: "nowrap" }}>{e.doc ?? "–"}</td>
                <td>{e.odooId ?? "–"}</td>
                <td>{e.origem}</td>
                <td>{e.ativo ? <Pilula tom="verde">Ativa</Pilula> : <Pilula>Inativa</Pilula>}</td>
                {admin && (
                  <td>
                    <form action={alternarEmpresa}><input type="hidden" name="id" value={e.id} /><button className="btn btn-sec btn-p">{e.ativo ? "Desativar" : "Ativar"}</button></form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="paginacao">
          {total} empresa(s)
          {pagina > 1 && <Link className="botao botao-borda" href={qs(pagina - 1)}>←</Link>}
          {pagina * 50 < total && <Link className="botao botao-borda" href={qs(pagina + 1)}>→</Link>}
        </div>
      </div>
    </>
  );
}

export const maxDuration = 300;
