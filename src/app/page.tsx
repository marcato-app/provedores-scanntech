import { Topo, Rodape } from "@/components/Topo";

export const metadata = { title: "Scanntech · Autorização para compartilhamento de dados" };

export default function Inicio() {
  return (
    <>
      <Topo />
      <main className="container" style={{ padding: "64px 24px 80px", maxWidth: 720 }}>
        <h1>Autorização para compartilhamento de dados</h1>
        <p>Para preencher o termo, use o link que a Scanntech enviou para a sua loja.</p>
        <p>Para completar el documento, use el enlace que Scanntech envió a su tienda.</p>
      </main>
      <Rodape />
    </>
  );
}
