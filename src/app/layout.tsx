import type { Metadata } from "next";
import { Sora } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const sora = Sora({ subsets: ["latin", "latin-ext"], variable: "--fonte-sora", display: "swap" });

export const metadata: Metadata = {
  title: "Scanntech · Autorização para compartilhamento de dados",
  description: "Termo de autorização para compartilhamento de dados do varejo com indústrias e distribuidores.",
  robots: { index: false, follow: false },
  icons: { icon: "/logo-scanntech-azul.svg" },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  await connection(); // toda página é gerada na hora, com o nonce da política de segurança (CSP)
  return (
    <html lang="pt-BR" className={sora.variable}>
      <body>{children}</body>
    </html>
  );
}
