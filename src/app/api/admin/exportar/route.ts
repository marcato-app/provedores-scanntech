import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { usuarioAtual } from "@/lib/acesso";
import { registrarEvento } from "@/lib/auditoria";
import { origemDaRequisicao } from "@/lib/requisicao";
import { filtroTermos, ROTULO_STATUS } from "@/lib/consulta";
import { listaEmpresas, type EmpresaEscolhida } from "@/lib/termos";
import { obterPais } from "@/lib/paises";

const fmt = (d: Date | null) => (d ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "");
const cel = (v: unknown) => {
  const s = String(v ?? "");
  // evita fórmulas ao abrir no Excel
  const seguro = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${seguro.replace(/"/g, '""')}"`;
};

/** Exporta os termos filtrados (campos preenchidos + situação da assinatura) em CSV para o Excel. */
export async function GET(req: Request) {
  const u = await usuarioAtual();
  if (!u) return NextResponse.json({ erro: "Não autorizado" }, { status: 401 });
  const f = Object.fromEntries(new URL(req.url).searchParams);
  const where = filtroTermos(f);
  const termos = await prisma.termo.findMany({ where, orderBy: { criadoEm: "desc" }, take: 50_000, include: { modelo: { select: { versao: true } } } });
  await registrarEvento({ tipo: "admin.exportou", ator: u.email, dados: { filtros: f, linhas: termos.length }, ...(await origemDaRequisicao()) });

  const cab = [
    "Nº", "País", "Situação", "Razão social", "Documento do varejo", "Cidade", "Estado", "Compartilhar estoque",
    "Distribuidores", "Indústrias", "Signatário", "Documento do signatário", "Cargo", "E-mail", "Telefone",
    "Criado em", "Assinado em", "IP da assinatura", "Versão do modelo", "Hash do original", "Hash do arquivo final",
    "Selado com certificado", "Revogado em", "Motivo da revogação", "ID",
  ];
  const linhas = termos.map((t) => {
    const idioma = obterPais(t.pais)?.idioma ?? "pt";
    return [
      t.numero, t.pais.toUpperCase(), ROTULO_STATUS[t.status], t.razaoSocial, t.docEmpresa, t.cidade, t.estado,
      t.compartilharEstoque ? "Sim" : "Não",
      listaEmpresas(t.distribuidores as unknown as EmpresaEscolhida[], idioma),
      listaEmpresas(t.industrias as unknown as EmpresaEscolhida[], idioma),
      t.signatarioNome, t.signatarioDoc, t.signatarioCargo, t.signatarioEmail, t.signatarioTelefone,
      fmt(t.criadoEm), fmt(t.assinadoEm), t.assinaturaIp, `v${t.modelo.versao}`, t.hashOriginal, t.hashFinal,
      t.seladoComCertificado ? "Sim" : "Não", fmt(t.revogadoEm), t.motivoRevogacao, t.id,
    ].map(cel).join(";");
  });
  const csv = "﻿" + [cab.map(cel).join(";"), ...linhas].join("\r\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="termos-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
