import { redirect } from "next/navigation";
import { Papel } from "@prisma/client";
import { auth, dominioPermitido } from "@/auth";
import { prisma } from "./db";
import { modoTeste } from "./ambiente";

export interface UsuarioLogado {
  email: string;
  nome: string | null;
  papel: Papel;
}

const adminsFixos = () =>
  (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);

/** Usuário logado e cadastrado (ou admin fixo pelo ADMIN_EMAILS). null se não tem acesso. */
export async function usuarioAtual(): Promise<UsuarioLogado | null> {
  const s = await auth();
  const email = s?.user?.email?.toLowerCase();
  if (!email || !dominioPermitido(email)) return null;
  if (adminsFixos().includes(email)) {
    await prisma.usuario.upsert({
      where: { email },
      create: { email, nome: s?.user?.name ?? null, papel: Papel.ADMIN, criadoPor: "ADMIN_EMAILS", ultimoAcesso: new Date() },
      update: { papel: Papel.ADMIN, ultimoAcesso: new Date() },
    });
    return { email, nome: s?.user?.name ?? null, papel: Papel.ADMIN };
  }
  let u = await prisma.usuario.findUnique({ where: { email } });
  // Modo teste: quem entra pela primeira vez vira admin, para não precisar de ADMIN_EMAILS.
  if (!u && modoTeste())
    u = await prisma.usuario.create({ data: { email, nome: s?.user?.name ?? null, papel: Papel.ADMIN, criadoPor: "modo-teste" } });
  if (!u) return null;
  await prisma.usuario.update({ where: { email }, data: { ultimoAcesso: new Date(), nome: u.nome ?? s?.user?.name ?? null } });
  return { email, nome: u.nome ?? s?.user?.name ?? null, papel: u.papel };
}

/** Para páginas: redireciona para o login ou para "sem acesso". */
export async function exigirUsuario(papel?: Papel): Promise<UsuarioLogado> {
  const s = await auth();
  if (!s?.user?.email) redirect("/admin/entrar");
  const u = await usuarioAtual();
  if (!u) redirect("/admin/sem-acesso");
  if (papel === Papel.ADMIN && u.papel !== Papel.ADMIN) redirect("/admin?erro=somente-admin");
  return u;
}

/** Para rotas de API e server actions: lança erro em vez de redirecionar. */
export async function exigirUsuarioApi(papel?: Papel): Promise<UsuarioLogado> {
  const u = await usuarioAtual();
  if (!u) throw new Error("NAO_AUTORIZADO");
  if (papel === Papel.ADMIN && u.papel !== Papel.ADMIN) throw new Error("SOMENTE_ADMIN");
  return u;
}
