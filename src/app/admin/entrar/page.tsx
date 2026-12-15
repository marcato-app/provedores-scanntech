import { redirect } from "next/navigation";
import { auth, provedoresDisponiveis, loginTesteHabilitado } from "@/auth";
import { entrar } from "../acoes";

export const metadata = { title: "Entrar · Termos de Autorização" };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const s = await auth();
  if (s?.user?.email) redirect("/admin");
  const { error } = await searchParams;
  const sso = provedoresDisponiveis.filter((p) => p.id !== "teste");

  return (
    <div className="entrar">
      <div className="cartao">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/marca/scanntech.svg" alt="Scanntech" width={180} height={28} style={{ height: 28, width: "auto" }} />
        <h1 style={{ fontSize: "1.25rem", margin: "22px 0 4px" }}>Termos de Autorização</h1>
        <p style={{ fontSize: "0.9rem", color: "var(--cinza)" }}>Painel interno</p>
        {error && <div className="alerta alerta-erro">Acesso negado. Use sua conta Scanntech.</div>}
        {sso.map((p) => (
          <form key={p.id} action={entrar.bind(null, p.id)}>
            <button className="botao botao-azul" style={{ width: "100%" }}>
              Entrar com {p.nome}
            </button>
          </form>
        ))}
        {!sso.length && !loginTesteHabilitado && (
          <div className="alerta alerta-aviso">SSO não configurado. Defina AUTH_OIDC_ISSUER, AUTH_OIDC_ID e AUTH_OIDC_SECRET.</div>
        )}
        {loginTesteHabilitado && (
          <form action={entrar.bind(null, "teste")} style={{ marginTop: 20, textAlign: "left" }}>
            <div className="alerta alerta-aviso">Login de teste (só fora de produção)</div>
            <div className="campo">
              <label htmlFor="email">E-mail</label>
              <input id="email" name="email" type="email" defaultValue="admin@scanntech.com" required />
            </div>
            <button className="botao botao-primario" style={{ width: "100%" }}>Entrar sem SSO</button>
          </form>
        )}
      </div>
    </div>
  );
}
