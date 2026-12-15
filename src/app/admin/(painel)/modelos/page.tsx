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
          <thead><tr><th>Versão</th><th>Título</th><th>Criada por</th><th>Em</th><th>Termos assinados</th><th>Situação</th><th></th></tr></thead>
          <tbody>
            {versoes.map((m) => (
              <tr key={m.id}>
                <td><Link href={`?pais=${pais.codigo}&ver=${m.id}`}>v{m.versao}</Link></td>
                <td>{m.titulo.replace(/\s*\((Clicksign|BORRADOR)\)\s*$/i, "")}</td>
                <td>{m.criadoPor === "seed" ? "Versão inicial" : m.criadoPor}</td>
                <td>{fmt(m.criadoEm)}</td>
                <td>{m._count.termos}</td>
                <td>{m.ativo ? <span className="selo selo-ASSINADO">Publicada</span> : <span className="selo selo-EXPIRADO">Não publicada</span>}</td>
                <td>{!m.ativo && <form action={ativarModelo}><input type="hidden" name="id" value={m.id} /><button className="btn btn-sec btn-p">Publicar</button></form>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="detalhe-grade">
        <div className="cartao">
          <h2>Nova versão ({pais.nome})</h2>
          <p className="ajuda">Edite o texto abaixo e salve como uma nova versão. A pré-visualização ao lado mostra como ele aparece para o varejo.</p>
          <details className="avancado">
            <summary>Guia de formatação e campos automáticos</summary>
            <ul className="guia-formato">
              <li><code># Texto</code> título do termo</li>
              <li><code>## Texto</code> título de seção</li>
              <li><code>**texto**</code> negrito</li>
              <li><code>- texto</code> item de lista</li>
              <li><code>&gt; texto</code> parágrafo recuado</li>
              <li><code>[caixa] esquerda | direita</code> quadro com duas colunas</li>
            </ul>
            <p className="ajuda">Campos preenchidos automaticamente com os dados do formulário:</p>
            <div className="campos-auto">{CAMPOS_MODELO.map((c) => <code key={c}>{`{{${c}}}`}</code>)}</div>
          </details>
          <AcaoForm acao={salvarModelo}>
            <input type="hidden" name="pais" value={pais.codigo} />
            <div className="campo"><label>Nome da versão</label><input name="titulo" defaultValue={visto?.titulo} /></div>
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
