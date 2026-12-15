import { auth } from "@/auth";
import { sair } from "../acoes";

export default async function SemAcesso() {
  const s = await auth();
  return (
    <div className="entrar">
      <div className="cartao">
        <h1 style={{ fontSize: "1.3rem" }}>Sem acesso</h1>
        <p>
          A conta <strong>{s?.user?.email}</strong> ainda não tem acesso ao painel de Termos de Autorização. Peça a um
          administrador para incluir você.
        </p>
        <form action={sair}>
          <button className="botao botao-borda">Sair</button>
        </form>
      </div>
    </div>
  );
}
