import { NextResponse } from "next/server";
import { TermoStatus } from "@prisma/client";
import { ErroUsuario, nomeArquivo, termoComToken } from "@/lib/termos";
import { obterPais } from "@/lib/paises";
import { registrarEvento } from "@/lib/auditoria";
import { origemDaRequisicao } from "@/lib/requisicao";
import { json } from "@/lib/api";

/** Download do PDF assinado por quem assinou (token no cabeçalho X-Token). */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  try {
    const t = await termoComToken(id, req.headers.get("x-token") ?? "");
    if (t.status !== TermoStatus.ASSINADO || !t.pdfFinal) throw new ErroUsuario("Termo ainda não assinado.", undefined, 409);
    const origem = await origemDaRequisicao();
    await registrarEvento({ termoId: id, tipo: "pdf.baixado", ator: t.signatarioEmail, dados: { por: "signatario" }, ...origem });
    return new NextResponse(new Uint8Array(t.pdfFinal), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${nomeArquivo(t, obterPais(t.pais)!.idioma)}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    if (e instanceof ErroUsuario) return json({ erro: e.message }, e.status);
    console.error(e);
    return json({ erro: "Erro interno." }, 500);
  }
}
