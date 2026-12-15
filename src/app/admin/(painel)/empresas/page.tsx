import Link from "next/link";
import { Papel, TipoEmpresa } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { PAISES, CODIGOS_PAIS, obterPais } from "@/lib/paises";
import { Bandeira } from "@/components/Bandeira";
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
  const [empresas, total, ativas] = await Promise.all([
    prisma.empresa.findMany({ where, orderBy: [{ pais: "asc" }, { nome: "asc" }], skip: (pagina - 1) * 50, take: 50 }),
    prisma.empresa.count({ where }),
    prisma.empresa.count({ where: { ativo: true } }),
  ]);
  const qs = (p: number) => `?${new URLSearchParams({ ...(f as Record<string, string>), pagina: String(p) })}`;

  return (
    <>
      <h1>Indústrias e distribuidores</h1>
      <p style={{ maxWidth: 760 }}>
        Empresas sugeridas ao varejo durante o preenchimento do formulário. A lista é atualizada diariamente a partir do
        Odoo. <strong>{ativas.toLocaleString("pt-BR")}</strong> empresas disponíveis.
      </p>
      {admin && (
        <div className="detalhe-grade secao">
          <div className="cartao">
            <h3>Sincronizar com o Odoo</h3>
            <p className="ajuda">Atualiza a lista agora, sem esperar a rotina diária. A conexão é configurada em <Link href="/admin/configuracoes?aba=odoo">Configurações</Link>.</p>
            <BotaoAcao acao={acaoSincronizarOdoo} className="botao botao-azul">Sincronizar agora</BotaoAcao>
          </div>
          <div className="cartao">
            <h3>Adicionar empresa</h3>
            <p className="ajuda">Para empresas que ainda não estão no Odoo.</p>
            <AcaoForm acao={adicionarEmpresa}>
              <div className="form-linha">
                <div className="campo"><label>País</label><select name="pais">{CODIGOS_PAIS.map((c) => <option key={c} value={c}>{PAISES[c].nome}</option>)}</select></div>
                <div className="campo"><label>Tipo</label><select name="tipo"><option value="INDUSTRIA">Indústria</option><option value="DISTRIBUIDOR">Distribuidor</option></select></div>
              </div>
              <div className="form-linha">
                <div className="campo"><label>Razão social</label><input name="nome" required /></div>
                <div className="campo"><label>Documento (CNPJ, RFC, NIT…)</label><input name="doc" /></div>
              </div>
              <Enviar>Adicionar</Enviar>
            </AcaoForm>
          </div>
        </div>
      )}
      <form className="filtros" method="get">
        <div className="campo"><label htmlFor="q">Buscar</label><input id="q" name="q" defaultValue={f.q} placeholder="Razão social ou documento" /></div>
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
          <thead><tr><th>País</th><th>Razão social</th><th>Tipo</th><th>Documento</th><th>Situação</th>{admin && <th></th>}</tr></thead>
          <tbody>
            {empresas.map((e) => (
              <tr key={e.id}>
                <td title={obterPais(e.pais)?.nome}><Bandeira pais={obterPais(e.pais)?.codigo ?? "br"} largura={20} /></td>
                <td style={{ fontWeight: 600 }}>
                  {e.nome}
                  {e.origem === "manual" && <> <Pilula tom="azul">Cadastro manual</Pilula></>}
                  {e.origem === "demo" && <> <Pilula>Exemplo</Pilula></>}
                </td>
                <td>{e.tipo === "INDUSTRIA" ? "Indústria" : "Distribuidor"}</td>
                <td style={{ whiteSpace: "nowrap" }}>{e.doc ?? "–"}</td>
                <td>{e.ativo ? <Pilula tom="verde">Disponível</Pilula> : <Pilula>Oculta</Pilula>}</td>
                {admin && (
                  <td>
                    <form action={alternarEmpresa}><input type="hidden" name="id" value={e.id} /><button className="btn btn-link btn-p" title={e.ativo ? "Deixa de aparecer no formulário" : "Volta a aparecer no formulário"}>{e.ativo ? "Ocultar" : "Mostrar"}</button></form>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <div className="paginacao">
          <span>{total.toLocaleString("pt-BR")} {total === 1 ? "empresa" : "empresas"} · página {pagina} de {Math.max(1, Math.ceil(total / 50))}</span>
          {pagina > 1 && <Link className="btn btn-sec btn-p" href={qs(pagina - 1)}>Anterior</Link>}
          {pagina * 50 < total && <Link className="btn btn-sec btn-p" href={qs(pagina + 1)}>Próxima</Link>}
        </div>
      </div>
    </>
  );
}

export const maxDuration = 300;
