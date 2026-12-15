import { Topo, Rodape } from "@/components/Topo";
import { Validador } from "@/components/Validador";
import { obterPais } from "@/lib/paises";

export const metadata = { title: "Scanntech · Conferir autenticidade" };

export default async function PaginaValidar({ searchParams }: { searchParams: Promise<{ pais?: string }> }) {
  const pais = obterPais((await searchParams).pais ?? "")?.codigo;
  return (
    <>
      <Topo paisAtual={pais} />
      <main className="container" style={{ maxWidth: 760, padding: "40px 24px 64px" }}>
        <Validador />
      </main>
      <Rodape pais={pais} />
    </>
  );
}
