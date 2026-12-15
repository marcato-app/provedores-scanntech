import Link from "next/link";
import { Papel } from "@prisma/client";
import { exigirUsuario } from "@/lib/acesso";
import { sair } from "../acoes";

export const dynamic = "force-dynamic";

export default async function LayoutPainel({ children }: { children: React.ReactNode }) {
  const u = await exigirUsuario();
  const admin = u.papel === Papel.ADMIN;
  return (
    <div className="painel">
      <nav className="painel-menu">
        <Link href="/admin" className="marca">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-scanntech-azul.svg" alt="" /> scanntech
        </Link>
        <span className="grupo">Consulta</span>
        <Link href="/admin">Termos</Link>
        <Link href="/admin/auditoria">Log de auditoria</Link>
        <Link href="/admin/empresas">Indústrias e distribuidores</Link>
        {admin && (
          <>
            <span className="grupo">Administração</span>
            <Link href="/admin/configuracoes">Configurações e APIs</Link>
            <Link href="/admin/modelos">Textos do termo</Link>
            <Link href="/admin/usuarios">Usuários</Link>
          </>
        )}
        <span className="grupo">Links públicos</span>
        <Link href="/" target="_blank">Formulários por país ↗</Link>
        <Link href="/validar" target="_blank">Conferir autenticidade ↗</Link>
        <div className="usuario">
          {u.email}
          <br />
          <small>{admin ? "Administrador" : "Leitor"}</small>
          <form action={sair}>
            <button className="botao botao-claro" style={{ color: "#fff", padding: "6px 0" }}>Sair</button>
          </form>
        </div>
      </nav>
      <div className="painel-conteudo">{children}</div>
    </div>
  );
}
