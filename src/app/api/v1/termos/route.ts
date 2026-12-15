import { Prisma, TermoStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { autenticarApi, logApi, paisesDaChave, respostaApi, SELECAO_API, termoParaApi } from "@/lib/apiLeitura";
import { obterPais } from "@/lib/paises";

export const dynamic = "force-dynamic";

/**
 * GET /api/v1/termos
 *   ?pais=br            filtra por país
 *   ?status=ASSINADO    RASCUNHO | AGUARDANDO_CODIGO | ASSINADO | REVOGADO | EXPIRADO
 *   ?documento=...      CNPJ/RUT/... do varejo (com ou sem pontuação)
 *   ?alteradoDesde=ISO  só o que mudou desde essa data/hora (para sincronização incremental)
 *   ?limit=100&offset=0 paginação (limit máx. 500)
 */
export async function GET(req: Request) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const q = new URL(req.url).searchParams;

  const w: Prisma.TermoWhereInput[] = [];
  const permitidos = paisesDaChave(ctx.chave);
  const pais = q.get("pais")?.toLowerCase();
  if (pais) {
    if (!obterPais(pais)) return respostaApi({ erro: "País inválido." }, 400);
    if (permitidos && !permitidos.includes(pais)) return respostaApi({ erro: "Esta chave não tem acesso a esse país." }, 403);
    w.push({ pais });
  } else if (permitidos) w.push({ pais: { in: permitidos } });

  const status = q.get("status")?.toUpperCase();
  if (status) {
    if (!(status in TermoStatus)) return respostaApi({ erro: "Status inválido." }, 400);
    w.push({ status: status as TermoStatus });
  }
  const doc = q.get("documento")?.trim();
  if (doc) {
    const digitos = doc.replace(/[^0-9a-z]/gi, "");
    w.push({ OR: [{ docEmpresa: doc }, ...(digitos ? [{ docEmpresa: { contains: digitos } }] : [])] });
  }
  const desde = q.get("alteradoDesde");
  if (desde) {
    const d = new Date(desde);
    if (isNaN(d.getTime())) return respostaApi({ erro: "alteradoDesde deve ser uma data ISO 8601." }, 400);
    w.push({ atualizadoEm: { gte: d } });
  }
  const limit = Math.min(Math.max(parseInt(q.get("limit") ?? "100", 10) || 100, 1), 500);
  const offset = Math.max(parseInt(q.get("offset") ?? "0", 10) || 0, 0);

  const where = w.length ? { AND: w } : {};
  const [total, termos] = await Promise.all([
    prisma.termo.count({ where }),
    prisma.termo.findMany({ where, select: SELECAO_API, orderBy: { atualizadoEm: "asc" }, take: limit, skip: offset }),
  ]);
  await logApi(ctx, "termos.listar", { filtros: Object.fromEntries(q), retornados: termos.length });
  return respostaApi({
    total,
    limit,
    offset,
    proximoOffset: offset + termos.length < total ? offset + termos.length : null,
    dados: termos.map((t) => termoParaApi(t)),
  });
}
