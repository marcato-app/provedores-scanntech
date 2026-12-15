import { Papel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuario } from "@/lib/acesso";
import { AcaoForm, Enviar } from "@/components/AcaoForm";
import { removerUsuario, salvarUsuario } from "../../acoes";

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
          <h2>Adicionar ou alterar</h2>
          <AcaoForm acao={salvarUsuario}>
            <div className="campo"><label>E-mail Scanntech</label><input name="email" type="email" required /></div>
            <div className="campo"><label>Papel</label><select name="papel"><option value="LEITOR">Leitor</option><option value="ADMIN">Administrador</option></select></div>
            <Enviar>Salvar</Enviar>
          </AcaoForm>
        </div>
      </div>
      <div className="tabela-wrap" style={{ marginTop: 16 }}>
        <table className="tabela">
          <thead><tr><th>E-mail</th><th>Nome</th><th>Papel</th><th>Último acesso</th><th>Incluído por</th><th></th></tr></thead>
          <tbody>
            {usuarios.map((u) => (
              <tr key={u.email}>
                <td>{u.email}</td>
                <td>{u.nome ?? "–"}</td>
                <td>{u.papel === Papel.ADMIN ? "Administrador" : "Leitor"}{fixos.includes(u.email) && " (fixo)"}</td>
                <td>{fmt(u.ultimoAcesso)}</td>
                <td>{u.criadoPor ?? "–"}</td>
                <td>
                  {u.email !== eu.email && !fixos.includes(u.email) && (
                    <form action={removerUsuario}><input type="hidden" name="email" value={u.email} /><button className="botao botao-borda" style={{ padding: "4px 10px" }}>Remover</button></form>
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
