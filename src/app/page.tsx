import Link from "next/link";
import { PAISES, CODIGOS_PAIS } from "@/lib/paises";
import { Topo, Rodape } from "@/components/Topo";

export default function Inicio() {
  return (
    <>
      <Topo />
      <main className="container" style={{ padding: "48px 24px 64px" }}>
        <h1>Autorização para compartilhamento de dados</h1>
        <p style={{ maxWidth: 680 }}>
          Escolha o país da sua loja. / Elija el país de su tienda.
        </p>
        <div className="paises-grade">
          {CODIGOS_PAIS.map((c) => (
            <Link key={c} href={`/${c}`} className="pais-cartao">
              <span aria-hidden>{PAISES[c].bandeira}</span> {PAISES[c].nome}
            </Link>
          ))}
        </div>
      </main>
      <Rodape />
    </>
  );
}
