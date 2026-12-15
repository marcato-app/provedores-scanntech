import Link from "next/link";
import { Papel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { PAISES, CODIGOS_PAIS, obterPais } from "@/lib/paises";
import { CAMPOS_MODELO, paraHtml } from "@/lib/modelo";
import { Bandeira } from "@/components/Bandeira";
import { AcaoForm, Enviar } from "@/components/AcaoForm";
import { ativarModelo, salvarModelo } from "../../acoes";

const fmt = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export default async function Modelos({ searchParams }: { searchParams: Promise<{ pais?: string; ver?: string }> }) {
  await exigirUsuario(Papel.ADMIN);
  const f = await searchParams;
  const pais = obterPais(f.pais ?? "br") ?? obterPais("br")!;
  const versoes = await prisma.termoModelo.findMany({
    where: { pais: pais.codigo },
    orderBy: { versao: "desc" },
    include: { _count: { select: { termos: true } } },
  });
  const ativo = versoes.find((m) => m.ativo);
  const visto = versoes.find((m) => m.id === f.ver) ?? ativo ?? versoes[0];

  return (
    <>
      <h1>Textos do termo</h1>
      <p style={{ maxWidth: 760 }}>
        Cada país tem seu texto, com versões. Termos já assinados ficam sempre ligados à versão que a pessoa aceitou; uma
        versão nova só vale para os próximos preenchimentos.
      </p>
      <nav className="abas">
        {CODIGOS_PAIS.map((c) => (
          <Link key={c} href={`?pais=${c}`} className={c === pais.codigo ? "ativo" : ""}><Bandeira pais={c} largura={18} /> {PAISES[c].nome}</Link>
        ))}
      </nav>
      <div className="tabela-wrap secao">
        <table className="tabela">
          <thead><tr><th>Versão</th><th>Título</th><th>Criada por</th><th>Em</th><th>Termos</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {versoes.map((m) => (
              <tr key={m.id}>
                <td><Link href={`?pais=${pais.codigo}&ver=${m.id}`}>v{m.versao}</Link></td>
                <td>{m.titulo}</td>
                <td>{m.criadoPor}</td>
                <td>{fmt(m.criadoEm)}</td>
                <td>{m._count.termos}</td>
                <td>{m.ativo ? <span className="selo selo-ASSINADO">Publicada</span> : <span className="selo selo-EXPIRADO">Rascunho/antiga</span>}</td>
                <td>{!m.ativo && <form action={ativarModelo}><input type="hidden" name="id" value={m.id} /><button className="btn btn-sec btn-p">Publicar</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="detalhe-grade">
        <div className="cartao">
          <h2>Nova versão ({pais.nome})</h2>
          <p className="ajuda">
            Formato: <code># título</code>, <code>## seção</code>, <code>&gt; parágrafo recuado</code>, <code>- item</code>,
            <code> [caixa] esquerda | direita</code>, <code>**negrito**</code>. Campos disponíveis:{" "}
            {CAMPOS_MODELO.map((c) => <code key={c} style={{ marginRight: 4 }}>{`{{${c}}}`}</code>)}
          </p>
          <AcaoForm acao={salvarModelo}>
            <input type="hidden" name="pais" value={pais.codigo} />
            <div className="campo"><label>Título interno</label><input name="titulo" defaultValue={visto?.titulo} /></div>
            <div className="campo"><label>Texto</label><textarea className="editor" name="corpo" defaultValue={visto?.corpo} /></div>
            <label className="check"><input type="checkbox" name="ativar" /> Publicar já (passa a valer para os próximos preenchimentos)</label>
            <Enviar>Salvar como nova versão</Enviar>
          </AcaoForm>
        </div>
        <div className="cartao">
          <h2>Pré-visualização {visto && `(v${visto.versao})`}</h2>
          {visto && <div className="termo-texto" style={{ maxHeight: 720 }} dangerouslySetInnerHTML={{ __html: paraHtml(visto.corpo) }} />}
        </div>
      </div>
    </>
  );
}
