import type { Metadata } from "next";
import { Montserrat } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";
import { modoTeste } from "@/lib/ambiente";

// Montserrat: alternativa livre à Gotham (fonte da marca, que exige licença própria para web)
const fonte = Montserrat({ subsets: ["latin", "latin-ext"], variable: "--fonte-marca", display: "swap" });

export const metadata: Metadata = {
  title: "Scanntech · Autorização para compartilhamento de dados",
  description: "Termo de autorização para compartilhamento de dados do varejo com indústrias e distribuidores.",
  robots: { index: false, follow: false },
  icons: { icon: "/logo-scanntech-azul.svg" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // toda página é gerada na hora, com o nonce da política de segurança (CSP)
  return (
    <html lang="pt-BR" className={fonte.variable}>
      <body>
        {children}
        {modoTeste() && <div className="faixa-teste" role="status">Ambiente de teste · use apenas dados fictícios</div>}
      </body>
    </html>
  );
}
