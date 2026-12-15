import { TipoEmpresa } from "@prisma/client";
import { obterPais } from "@/lib/paises";
import { buscarEmpresas } from "@/lib/odoo";
import { rotaPublica } from "@/lib/api";
import { ErroUsuario } from "@/lib/termos";

export async function GET(req: Request, { params }: { params: Promise<{ pais: string }> }) {
  const { pais: codigo } = await params;
  return rotaPublica("empresas", { max: 240, janelaS: 300 }, async () => {
    const pais = obterPais(codigo);
    if (!pais) throw new ErroUsuario("País inválido.", undefined, 404);
    const u = new URL(req.url);
    const tipo = (u.searchParams.get("tipo") ?? "").toLowerCase() === "distribuidor" ? TipoEmpresa.DISTRIBUIDOR : TipoEmpresa.INDUSTRIA;
    const q = (u.searchParams.get("q") ?? "").slice(0, 80);
    return { itens: await buscarEmpresas(pais.codigo, tipo, q) };
  });
}
