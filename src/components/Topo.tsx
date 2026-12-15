import Link from "next/link";
import { PAISES, CODIGOS_PAIS } from "@/lib/paises";

export function Topo({ paisAtual, subtitulo }: { paisAtual?: string; subtitulo?: string }) {
  return (
    <header className="topo">
      <div className="container">
        <Link href={paisAtual ? `/${paisAtual}` : "/"} className="marca" aria-label="Scanntech">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-scanntech-azul.svg" alt="" />
          <span>
            scanntech
            {subtitulo && <small>{subtitulo}</small>}
          </span>
        </Link>
        <nav className="paises-menu" aria-label="País">
          {CODIGOS_PAIS.map((c) => (
            <Link key={c} href={`/${c}`} className={c === paisAtual ? "ativo" : ""}>
              {PAISES[c].bandeira} {PAISES[c].nome}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function Rodape({ texto }: { texto?: string }) {
  return (
    <footer className="rodape">
      <div className="container">
        <span>© {new Date().getFullYear()} Scanntech</span>
        <span>{texto}</span>
        <Link href="/validar">Conferir autenticidade de um documento</Link>
      </div>
    </footer>
  );
}
