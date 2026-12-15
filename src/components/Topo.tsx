import { PAISES, type CodigoPais } from "@/lib/paises";
import { Bandeira } from "./Bandeira";

/**
 * Cabeçalho das páginas públicas. Cada país tem o seu link e a página não oferece
 * troca de país: o varejo só vê o país do link que recebeu.
 */
export function Topo({ paisAtual }: { paisAtual?: CodigoPais }) {
  const pais = paisAtual ? PAISES[paisAtual] : null;
  return (
    <header className="topo">
      <div className="container">
        <span className="marca" aria-label="Scanntech">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-scanntech-azul.svg" alt="" />
          <span>scanntech</span>
        </span>
        {pais && (
          <span className="topo-pais">
            <Bandeira pais={paisAtual!} largura={24} /> {pais.nome}
          </span>
        )}
      </div>
    </header>
  );
}

export function Rodape({ texto, pais }: { texto?: string; pais?: CodigoPais }) {
  const es = pais && PAISES[pais].idioma === "es";
  return (
    <footer className="rodape">
      <div className="container">
        <span>© {new Date().getFullYear()} Scanntech</span>
        <span>{texto}</span>
        <a href={pais ? `/validar?pais=${pais}` : "/validar"}>
          {es ? "Verificar la autenticidad de un documento" : "Conferir autenticidade de um documento"}
        </a>
      </div>
    </footer>
  );
}
