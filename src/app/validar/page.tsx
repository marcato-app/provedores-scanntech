import { Topo, Rodape } from "@/components/Topo";
import { Validador } from "@/components/Validador";

export const metadata = { title: "Scanntech · Conferir autenticidade" };

export default function PaginaValidar() {
  return (
    <>
      <Topo subtitulo="Conferir autenticidade" />
      <main className="container" style={{ maxWidth: 760, padding: "40px 24px 64px" }}>
        <Validador />
      </main>
      <Rodape />
    </>
  );
}
