import type { Metadata } from "next";
import { Sora } from "next/font/google";
import "./globals.css";

const sora = Sora({ subsets: ["latin", "latin-ext"], variable: "--fonte-sora", display: "swap" });

export const metadata: Metadata = {
  title: "Scanntech · Autorização para compartilhamento de dados",
  description: "Termo de autorização para compartilhamento de dados do varejo com indústrias e distribuidores.",
  robots: { index: false, follow: false },
  icons: { icon: "/logo-scanntech-azul.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={sora.variable}>
      <body>{children}</body>
    </html>
  );
}
