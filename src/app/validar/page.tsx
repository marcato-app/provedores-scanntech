import { Topo, Rodape } from "@/components/Topo";
import { Validador } from "@/components/Validador";
import { Hero } from "@/components/Hero";
import { PAISES } from "@/lib/paises";
import { obterPais } from "@/lib/paises";

export const metadata = { title: "Scanntech · Conferir autenticidade" };

export default async function PaginaValidar({ searchParams }: { searchParams: Promise<{ pais?: string }> }) {
  const pais = obterPais((await searchParams).pais ?? "")?.codigo;
  return (
    <>
      <Topo paisAtual={pais} />
      <Hero
        curto
        sobretitulo={pais ? `Scanntech · ${PAISES[pais].nome}` : "Scanntech"}
        titulo={pais && PAISES[pais].idioma === "es" ? "Verificar autenticidad" : "Conferir autenticidade"}
        sub={pais && PAISES[pais].idioma === "es" ? "Confirme que el PDF es el original firmado." : "Confirme se o PDF é o original assinado."}
      />
      <main className="pagina-simples">
        <Validador />
      </main>
      <Rodape pais={pais} />
    </>
  );
}
