import { Prisma, TermoStatus } from "@prisma/client";
import { obterPais } from "./paises";

export interface Filtros {
  pais?: string;
  status?: string;
  q?: string;
  de?: string;
  ate?: string;
  estoque?: string;
  pagina?: string;
}

/** Monta o filtro do banco a partir da URL (usado na tela e na exportação). */
export function filtroTermos(f: Filtros): Prisma.TermoWhereInput {
  const w: Prisma.TermoWhereInput[] = [];
  if (f.pais && obterPais(f.pais)) w.push({ pais: f.pais });
  if (f.status && f.status in TermoStatus) w.push({ status: f.status as TermoStatus });
  if (f.estoque === "sim") w.push({ compartilharEstoque: true });
  if (f.estoque === "nao") w.push({ compartilharEstoque: false });
  if (f.de && /^\d{4}-\d{2}-\d{2}$/.test(f.de)) w.push({ criadoEm: { gte: new Date(`${f.de}T00:00:00Z`) } });
  if (f.ate && /^\d{4}-\d{2}-\d{2}$/.test(f.ate)) w.push({ criadoEm: { lt: new Date(new Date(`${f.ate}T00:00:00Z`).getTime() + 86_400_000) } });
  const q = f.q?.trim();
  if (q) {
    const n = Number(q);
    const digitos = q.replace(/\D/g, "");
    w.push({
      OR: [
        ...(Number.isInteger(n) && n > 0 && n < 2 ** 31 ? [{ numero: n }] : []),
        { razaoSocial: { contains: q, mode: "insensitive" } },
        { docEmpresa: { contains: q, mode: "insensitive" } },
        ...(digitos.length >= 4 ? [{ docEmpresa: { contains: digitos } }] : []),
        { signatarioNome: { contains: q, mode: "insensitive" } },
        { signatarioEmail: { contains: q, mode: "insensitive" } },
        { signatarioDoc: { contains: q, mode: "insensitive" } },
        { cidade: { contains: q, mode: "insensitive" } },
        { textoRenderizado: { contains: q, mode: "insensitive" } }, // pega nomes de indústrias/distribuidores
      ],
    });
  }
  return w.length ? { AND: w } : {};
}

export const ROTULO_STATUS: Record<TermoStatus, string> = {
  RASCUNHO: "Preenchido, não assinado",
  AGUARDANDO_CODIGO: "Aguardando código",
  ASSINADO: "Assinado",
  REVOGADO: "Revogado",
  EXPIRADO: "Expirado",
};
