import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { usuarioAtual } from "@/lib/acesso";
import { registrarEvento } from "@/lib/auditoria";
import { origemDaRequisicao } from "@/lib/requisicao";
import { nomeArquivo } from "@/lib/termos";
import { obterPais } from "@/lib/paises";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const u = await usuarioAtual();
  if (!u) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const { id } = await params;
  const t = /^[0-9a-f-]{36}$/i.test(id) ? await prisma.termo.findUnique({ where: { id } }) : null;
  if (!t?.pdfFinal) return NextResponse.json({ erro: "PDF não encontrado" }, { status: 404 });
  await registrarEvento({ termoId: id, tipo: "pdf.baixado", ator: u.email, dados: { por: "painel" }, ...(await origemDaRequisicao()) });
  return new NextResponse(new Uint8Array(t.pdfFinal), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${nomeArquivo(t, obterPais(t.pais)!.idioma)}"`,
      "Cache-Control": "no-store",
    },
  });
}
