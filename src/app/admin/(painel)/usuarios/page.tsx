import { Papel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { AcaoForm, Enviar } from "@/components/AcaoForm";
import { removerUsuario, salvarUsuario } from "../../acoes";

/** Quem incluiu o usuário, em linguagem de negócio. */
const incluidoPor = (v: string | null) =>
  !v ? "–" : v === "ADMIN_EMAILS" ? "Configuração do servidor" : v === "modo-teste" ? "Primeiro acesso" : v === "sso" ? "Login SSO" : v;

const fmt = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" }) : "nunca");

export default async function Usuarios() {
  const eu = await exigirUsuario(Papel.ADMIN);
  const usuarios = await prisma.usuario.findMany({ orderBy: [{ papel: "asc" }, { email: "asc" }] });
  const fixos = (process.env.ADMIN_EMAILS || "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return (
    <>
      <h1>Usuários</h1>
      <p style={{ maxWidth: 760 }}>
        O login é pelo SSO Scanntech. Aqui você define quem entra e o que pode fazer: <strong>Leitor</strong> consulta termos,
        log e empresas; <strong>Administrador</strong> também altera configurações, chaves das APIs, textos do termo e usuários.
      </p>
      <div className="detalhe-grade">
        <div className="cartao">
          <h2>Dar acesso</h2>
          <p className="ajuda">Para mudar o papel de alguém, informe o mesmo e-mail com o novo perfil.</p>
          <AcaoForm acao={salvarUsuario}>
            <div className="campo"><label>E-mail Scanntech</label><input name="email" type="email" required /></div>
            <div className="campo"><label>Perfil</label><select name="papel"><option value="LEITOR">Leitor</option><option value="ADMIN">Administrador</option></select></div>
            <Enviar>Salvar</Enviar>
          </AcaoForm>
        </div>
      </div>
      <div className="tabela-wrap" style={{ marginTop: 16 }}>
        <table className="tabela">
          <thead><tr><th>E-mail</th><th>Nome</th><th>Perfil</th><th>Último acesso</th><th>Incluído por</th><th></th></tr></thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.email}>
                <td>{u.email}</td>
                <td>{u.nome ?? "–"}</td>
                <td>{u.papel === Papel.ADMIN ? <span className="pilula pilula-azul">Administrador</span> : <span className="pilula">Leitor</span>}</td>
                <td>{fmt(u.ultimoAcesso)}</td>
                <td className="sec">{incluidoPor(u.criadoPor)}</td>
                <td>
                  {fixos.includes(u.email) ? <span className="sec" title="Definido na configuração do servidor">Permanente</span> : u.email !== eu.email && (
                    <form action={removerUsuario}><input type="hidden" name="email" value={u.email} /><button className="btn btn-link btn-p texto-perigo">Remover</button></form>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
