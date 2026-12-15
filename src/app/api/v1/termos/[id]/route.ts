import { prisma } from "@/lib/db";
import { autenticarApi, logApi, paisesDaChave, respostaApi, SELECAO_API, termoParaApi } from "@/lib/apiLeitura";

export const dynamic = "force-dynamic";

/** GET /api/v1/termos/{id ou número} — um termo, com o texto aceito. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const where = /^[0-9a-f-]{36}$/i.test(id) ? { id } : /^\d{1,9}$/.test(id) ? { numero: Number(id) } : null;
  const t = where ? await prisma.termo.findUnique({ where, select: { ...SELECAO_API, textoRenderizado: true } }) : null;
  const permitidos = paisesDaChave(ctx.chave);
  if (!t || (permitidos && !permitidos.includes(t.pais))) return respostaApi({ erro: "Termo não encontrado." }, 404);
  await logApi(ctx, "termos.ler", {}, t.id);
  const { textoRenderizado, ...resto } = t;
  return respostaApi(termoParaApi(resto, textoRenderizado));
}
