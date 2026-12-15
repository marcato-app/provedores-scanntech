import Link from "next/link";
import { TermoStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { filtroTermos, ROTULO_STATUS, type Filtros } from "@/lib/consulta";
import { PAISES, CODIGOS_PAIS } from "@/lib/paises";
import type { EmpresaEscolhida } from "@/lib/termos";
import { fmtDia } from "@/lib/eventos";
import { Icone } from "@/components/admin/Icone";
import { Bandeira } from "@/components/Bandeira";
import { Cabecalho, Status } from "@/components/admin/Pagina";

const POR_PAGINA = 25;

export default async function ListaTermos({ searchParams }: { searchParams: Promise<Filtros & { erro?: string }> }) {
  const f = await searchParams;
  const where = filtroTermos(f);
  const pagina = Math.max(1, Number(f.pagina) || 1);
  const inicioMes = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  const semStatus = filtroTermos({ ...f, status: undefined });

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
    prisma.termo.count({ where: { ...semStatus, status: TermoStatus.ASSINADO } }),
    prisma.termo.count({ where: { ...semStatus, status: { in: [TermoStatus.RASCUNHO, TermoStatus.AGUARDANDO_CODIGO] } } }),
    prisma.termo.count({ where: { ...semStatus, status: TermoStatus.ASSINADO, assinadoEm: { gte: inicioMes } } }),
    prisma.termo.count({ where: { ...semStatus, status: TermoStatus.REVOGADO } }),
  ]);
  const paginas = Math.max(1, Math.ceil(total / POR_PAGINA));
  const qs = (extra: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams(
      Object.entries({ ...f, ...extra }).filter(([k, v]) => v !== undefined && v !== "" && k !== "erro") as [string, string][],
    );
    const s = p.toString();
    return s ? `?${s}` : "?";
  };
  const filtrosAtivos = [f.pais, f.estoque, f.de, f.ate].filter(Boolean).length;
  const kpis = [
    { rotulo: "Assinados", valor: assinados, icone: "ok", tom: "verde", href: qs({ status: "ASSINADO", pagina: undefined }), ativo: f.status === "ASSINADO" },
    { rotulo: "Assinados neste mês", valor: doMes, icone: "calendario", tom: "azul", href: qs({ status: "ASSINADO", pagina: undefined }), ativo: false },
    { rotulo: "Aguardando assinatura", valor: pendentes, icone: "relogio", tom: "amarelo", href: qs({ status: "AGUARDANDO_CODIGO", pagina: undefined }), ativo: f.status === "AGUARDANDO_CODIGO" },
    { rotulo: "Revogados", valor: revogados, icone: "proibido", tom: "vermelho", href: qs({ status: "REVOGADO", pagina: undefined }), ativo: f.status === "REVOGADO" },
  ];

  return (
    <>
      <Cabecalho
        titulo="Termos de Autorização"
        descricao="Todos os termos preenchidos nos formulários dos 7 países."
        acoes={
          <a className="btn btn-sec" href={`/api/admin/exportar${qs({ pagina: undefined })}`}>
            <Icone nome="baixar" tamanho={16} /> Exportar CSV
          </a>
        }
      />
      {f.erro === "somente-admin" && <div className="alerta alerta-erro">Essa área é só para administradores.</div>}
      {f.erro === "nao-encontrado" && <div className="alerta alerta-erro">Termo não encontrado.</div>}

      <div className="kpis">
        {kpis.map((k) => (
          <Link key={k.rotulo} href={k.href} className={`kpi kpi-${k.tom} ${k.ativo ? "ativo" : ""}`}>
            <span className="kpi-ico"><Icone nome={k.icone} tamanho={18} /></span>
            <span className="kpi-valor">{k.valor}</span>
            <span className="kpi-rotulo">{k.rotulo}</span>
          </Link>
        ))}
      </div>

      <form className="busca-barra" method="get">
        <div className="busca-campo">
          <Icone nome="busca" tamanho={17} />
          <input name="q" defaultValue={f.q} placeholder="Buscar por nº, varejo, CNPJ, signatário ou indústria" aria-label="Buscar" />
        </div>
        <select name="status" defaultValue={f.status ?? ""} aria-label="Situação" className="sel">
          <option value="">Todas as situações</option>
          {Object.entries(ROTULO_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <details className="mais-filtros" open={filtrosAtivos > 0}>
          <summary className="btn btn-sec"><Icone nome="filtro" tamanho={15} /> Filtros{filtrosAtivos ? ` (${filtrosAtivos})` : ""}</summary>
          <div className="mais-filtros-painel">
            <label>País
              <select name="pais" defaultValue={f.pais ?? ""} className="sel">
                <option value="">Todos</option>
                {CODIGOS_PAIS.map((c) => <option key={c} value={c}>{PAISES[c].nome}</option>)}
              </select>
            </label>
            <label>Estoque
              <select name="estoque" defaultValue={f.estoque ?? ""} className="sel">
                <option value="">Todos</option>
                <option value="sim">Compartilha estoque</option>
                <option value="nao">Não compartilha</option>
              </select>
            </label>
            <label>De<input type="date" name="de" defaultValue={f.de} className="sel" /></label>
            <label>Até<input type="date" name="ate" defaultValue={f.ate} className="sel" /></label>
          </div>
        </details>
        <button className="btn btn-pri">Buscar</button>
        {(f.q || f.status || filtrosAtivos > 0) && <Link className="btn btn-link" href="/admin">Limpar</Link>}
      </form>

      <section className="bloco">
        <div className="lista-info">
          <strong>{total}</strong> {total === 1 ? "termo" : "termos"}
          {f.status && <> · {ROTULO_STATUS[f.status as TermoStatus]}</>}
        </div>

        <table className="tab tab-termos">
          <thead>
            <tr>
              <th>Nº</th><th>Varejo</th><th>Autorizou</th><th>Signatário</th><th>Situação</th><th>Data</th><th aria-label="Abrir"></th>
            </tr>
          </thead>
          <tbody>
            {termos.map((t) => {
              const ind = t.industrias as unknown as EmpresaEscolhida[];
              const dis = t.distribuidores as unknown as EmpresaEscolhida[];
              return (
                <tr key={t.id}>
                  <td className="num">
                    <Link href={`/admin/termos/${t.id}`} className="linha-link">#{t.numero}</Link>
                  </td>
                  <td>
                    <div className="principal">{t.razaoSocial}</div>
                    <div className="sec"><Bandeira pais={t.pais} largura={16} /> {t.docEmpresa} · {t.cidade}/{t.estado}</div>
                  </td>
                  <td><Autorizou ind={ind} dis={dis} estoque={t.compartilharEstoque} /></td>
                  <td>
                    <div>{t.signatarioNome}</div>
                    <div className="sec">{t.signatarioEmail}</div>
                  </td>
                  <td><Status s={t.status} /></td>
                  <td className="data">
                    <div>{fmtDia(t.assinadoEm ?? t.criadoEm)}</div>
                    <div className="sec">{t.assinadoEm ? "assinado" : "preenchido"}</div>
                  </td>
                  <td className="seta"><Icone nome="seta" tamanho={16} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>

        <ul className="cartoes-termos">
          {termos.map((t) => {
            const ind = t.industrias as unknown as EmpresaEscolhida[];
            const dis = t.distribuidores as unknown as EmpresaEscolhida[];
            return (
              <li key={t.id}>
                <Link href={`/admin/termos/${t.id}`}>
                  <div className="ct-topo">
                    <span className="ct-num">#{t.numero} · <Bandeira pais={t.pais} largura={16} /> {PAISES[t.pais as keyof typeof PAISES]?.nome}</span>
                    <Status s={t.status} />
                  </div>
                  <div className="principal">{t.razaoSocial}</div>
                  <div className="sec">{t.docEmpresa} · {t.cidade}/{t.estado}</div>
                  <Autorizou ind={ind} dis={dis} estoque={t.compartilharEstoque} />
                  <div className="ct-rodape">
                    <span><Icone nome="pessoa" tamanho={14} /> {t.signatarioNome}</span>
                    <span>{fmtDia(t.assinadoEm ?? t.criadoEm)}</span>
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>

        {!termos.length && <div className="vazio">Nenhum termo encontrado com esses filtros.</div>}

        {paginas > 1 && (
          <div className="paginacao">
            <span>Página {pagina} de {paginas}</span>
            {pagina > 1 && <Link className="btn btn-sec btn-p" href={qs({ pagina: pagina - 1 })}>Anterior</Link>}
            {pagina < paginas && <Link className="btn btn-sec btn-p" href={qs({ pagina: pagina + 1 })}>Próxima</Link>}
          </div>
        )}
      </section>
    </>
  );
}

function Autorizou({ ind, dis, estoque }: { ind: EmpresaEscolhida[]; dis: EmpresaEscolhida[]; estoque: boolean }) {
  const nomes = (l: EmpresaEscolhida[]) => l.map((e) => e.nome).join(", ");
  return (
    <div className="autorizou">
      {ind.length > 0 && (
        <span className="etq" title={nomes(ind)}>
          <Icone nome="empresas" tamanho={13} /> {ind.length === 1 ? ind[0]!.nome : `${ind.length} indústrias`}
        </span>
      )}
      {dis.length > 0 && (
        <span className="etq" title={nomes(dis)}>
          <Icone nome="caixa" tamanho={13} /> {dis.length === 1 ? dis[0]!.nome : `${dis.length} distribuidores`}
        </span>
      )}
      {estoque && <span className="etq etq-azul">+ estoque</span>}
      {!ind.length && !dis.length && <span className="sec">–</span>}
    </div>
  );
}
