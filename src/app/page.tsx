import { Topo, Rodape } from "@/components/Topo";
import { Hero } from "@/components/Hero";

export const metadata = { title: "Scanntech · Autorização para compartilhamento de dados" };

export default function Inicio() {
  return (
    <>
      <Topo />
      <Hero curto sobretitulo="Scanntech" titulo="Autorização para compartilhamento de dados" sub="Autorización para compartir datos" />
      <main className="pagina-simples">
        <div className="cartao-form">
          <p><strong>Para preencher o termo, use o link que a Scanntech enviou para a sua loja.</strong></p>
          <p style={{ margin: 0 }}>Para completar el documento, use el enlace que Scanntech envió a su tienda.</p>
        </div>
      </main>
      <Rodape />
    </>
  );
}
