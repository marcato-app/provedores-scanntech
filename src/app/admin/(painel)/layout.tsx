import "../admin.css";
import { Papel } from "@prisma/client";
import { exigirUsuario } from "@/lib/acesso";
import { Menu } from "@/components/admin/Menu";

export const dynamic = "force-dynamic";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario();
  return (
    <div className="adm">
      <Menu email={u.email} nome={u.nome} admin={u.papel === Papel.ADMIN} />
      <main className="adm-conteudo">{children}</main>
    </div>
  );
}
