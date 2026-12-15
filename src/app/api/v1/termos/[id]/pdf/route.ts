import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { autenticarApi, logApi, paisesDaChave, respostaApi } from "@/lib/apiLeitura";
import { nomeArquivo } from "@/lib/termos";
import { obterPais } from "@/lib/paises";

export const dynamic = "force-dynamic";

/** GET /api/v1/termos/{id}/pdf — o PDF assinado (o mesmo enviado por e-mail). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ctx = await autenticarApi(req);
  if (ctx instanceof Response) return ctx;
  const { id } = await params;
  const t = /^[0-9a-f-]{36}$/i.test(id) ? await prisma.termo.findUnique({ where: { id } }) : null;
  const permitidos = paisesDaChave(ctx.chave);
  if (!t?.pdfFinal || (permitidos && !permitidos.includes(t.pais))) return respostaApi({ erro: "PDF não encontrado." }, 404);
  await logApi(ctx, "termos.pdf", {}, t.id);
  return new NextResponse(new Uint8Array(t.pdfFinal), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nomeArquivo(t, obterPais(t.pais)!.idioma)}"`,
      "Cache-Control": "no-store",
      "X-Hash-SHA256": t.hashFinal ?? "",
    },
  });
}
