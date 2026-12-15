import { autenticarApi, respostaApi } from "@/lib/apiLeitura";

export const dynamic = "force-dynamic";

/** GET /api/v1/status — confere se a chave funciona. */
export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  return respostaApi({ ok: true, chave: ctx.chave.nome, paises: ctx.chave.paises.length ? ctx.chave.paises : "todos", horario: new Date() });
}
