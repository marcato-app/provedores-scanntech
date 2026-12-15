import "../admin.css";
import { cookies } from "next/headers";
import { Inter } from "next/font/google";
import { Papel } from "@prisma/client";
import { exigirUsuario } from "@/lib/acesso";
import { Menu } from "@/components/admin/Menu";

// Inter no painel: leitura melhor em tabelas e formulários densos
const ui = Inter({ subsets: ["latin", "latin-ext"], variable: "--fonte-ui", display: "swap" });

export const dynamic = "force-dynamic";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario();
  const recolhido = (await cookies()).get("adm_menu")?.value === "recolhido";
  return (
    <div className={`adm ${ui.variable} ${recolhido ? "recolhido" : ""}`}>
      <Menu email={u.email} nome={u.nome} admin={u.papel === Papel.ADMIN} recolhidoInicial={recolhido} />
      <main className="adm-conteudo">{children}</main>
    </div>
  );
}
