import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { obterPais } from "@/lib/paises";
import { lerConfigPais } from "@/lib/config";
import { TEXTOS } from "@/lib/textos";
import { Topo, Rodape } from "@/components/Topo";
import { Formulario } from "@/components/Formulario";
import { Hero } from "@/components/Hero";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ pais: string }> }): Promise<Metadata> {
  const pais = obterPais((await params).pais);
  if (!pais) return {};
  return { title: `Scanntech · ${TEXTOS[pais.idioma].tituloPagina} · ${pais.nome}` };
}

export default async function PaginaPais({ params }: { params: Promise<{ pais: string }> }) {
  const pais = obterPais((await params).pais);
  if (!pais) notFound();
  const cfg = await lerConfigPais(pais.codigo);
  const t = TEXTOS[pais.idioma];

  return (
    <>
      <Topo paisAtual={pais.codigo} />
      <Hero sobretitulo={`Scanntech · ${pais.nome}`} titulo={t.tituloPagina} sub={t.subtitulo} intro={t.introducao} selos={t.selos} />
      <div className="pagina">
        <aside className="lateral">
          <div className="painel-info">
            <h3>{t.comoFunciona}</h3>
            <ol className="passos-info">
              {t.comoFuncionaItens.map(([titulo, texto]) => (
                <li key={titulo}>
                  <strong>{titulo}</strong> {texto}
                </li>
              ))}
            </ol>
          </div>
          {(cfg.contatoEmail || cfg.contatoTelefone) && (
            <div className="contato">
              <strong>{t.duvidas}</strong>
              {cfg.contatoEmail && <a href={`mailto:${cfg.contatoEmail}`}>{cfg.contatoEmail}</a>}
              {cfg.contatoEmail && cfg.contatoTelefone && <br />}
              {cfg.contatoTelefone}
            </div>
          )}
        </aside>
        <main>
          {cfg.ativo ? (
            <Formulario
              pais={{
                codigo: pais.codigo,
                idioma: pais.idioma,
                rotuloDocEmpresa: pais.docEmpresa.rotulo,
                exemploDocEmpresa: pais.docEmpresa.exemplo,
                rotuloDocPessoa: pais.docPessoa.rotulo,
                exemploDocPessoa: pais.docPessoa.exemplo,
                rotuloRegiao: pais.regiao.rotulo,
                opcoesRegiao: pais.regiao.opcoes ?? null,
              }}
            />
          ) : (
            <div className="alerta alerta-aviso">Formulário indisponível no momento.</div>
          )}
        </main>
      </div>
      <Rodape pais={pais.codigo} />
    </>
  );
}
