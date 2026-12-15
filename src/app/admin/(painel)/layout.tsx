import "../admin.css";
import { cookies } from "next/headers";
import { Papel } from "@prisma/client";
import { exigirUsuario } from "@/lib/acesso";
import { Menu } from "@/components/admin/Menu";

export const dynamic = "force-dynamic";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario();
  const recolhido = (await cookies()).get("adm_menu")?.value === "recolhido";
  return (
    <div className={`adm ${recolhido ? "recolhido" : ""}`}>
      <Menu email={u.email} nome={u.nome} admin={u.papel === Papel.ADMIN} recolhidoInicial={recolhido} />
      <main className="adm-conteudo">{children}</main>
    </div>
  );
}
