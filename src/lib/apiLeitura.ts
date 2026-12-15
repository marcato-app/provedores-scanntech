import { NextResponse } from "next/server";
import type { ChaveApi, Termo, TermoModelo } from "@prisma/client";
import { prisma } from "./db";
import { sha256, tokenAleatorio } from "./seguranca";
import { dentroDoLimite } from "./limite";
import { registrarEvento } from "./auditoria";
import { urlApp } from "./ambiente";

/**
 * API de leitura (/api/v1) para sistemas internos, como o Apps Scanntech.
 * - Autenticação por chave: "Authorization: Bearer <chave>" ou "X-API-KEY: <chave>".
 * - A chave só lê. Pode ser limitada a alguns países. Só o hash fica no banco.
 * - Limite: 120 requisições por minuto por chave. Cada chamada vai para o log de auditoria.
 */

export const PREFIXO_CHAVE = "sct_";
const LIMITE_MIN = 120;

export function gerarChave(): { valor: string; prefixo: string; hash: string } {
  const valor = PREFIXO_CHAVE + tokenAleatorio(32);
  return { valor, prefixo: valor.slice(0, 10), hash: sha256(valor) };
}

export function respostaApi(dados: unknown, status = 200, extra: Record<string, string> = {}) {
  return NextResponse.json(dados, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...extra },
  });
}

export interface ContextoApi {
  chave: ChaveApi;
  ip: string | null;
  userAgent: string | null;
}

function ipDe(req: Request) {
  const xff = req.headers.get("x-forwarded-for");
  return (xff ? xff.split(",")[0] : req.headers.get("x-real-ip"))?.trim() || null;
}

/** Valida a chave e o limite. Devolve o contexto, ou a resposta de erro pronta. */
export async function autenticarApi(req: Request): Promise<ContextoApi | NextResponse> {
  const auth = req.headers.get("authorization") ?? "";
  const valor = (auth.match(/^Bearer\s+(\S+)$/i)?.[1] ?? req.headers.get("x-api-key") ?? "").trim();
  const ip = ipDe(req);
  const naoAutorizado = () =>
    respostaApi({ erro: "Chave de API ausente, inválida ou revogada." }, 401, { "WWW-Authenticate": 'Bearer realm="api"' });

  // quem errou a chave 30 vezes em 10 minutos fica bloqueado, mesmo que acerte depois
  const chaveFalha = `api-falha:${ip ?? "?"}`;
  const falhas = await prisma.limiteRequisicao.findUnique({ where: { chave: chaveFalha } });
  if (falhas && falhas.janelaAte > new Date() && falhas.contagem >= 30)
    return respostaApi({ erro: "Muitas tentativas inválidas. Aguarde 10 minutos." }, 429, { "Retry-After": "600" });

  const chave = valor.startsWith(PREFIXO_CHAVE) && valor.length <= 100 ? await prisma.chaveApi.findUnique({ where: { hash: sha256(valor) } }) : null;
  if (!chave || chave.revogadaEm || (chave.expiraEm && chave.expiraEm < new Date())) {
    await dentroDoLimite(chaveFalha, 30, 600);
    return naoAutorizado();
  }
  if (!(await dentroDoLimite(`api:${chave.id}`, LIMITE_MIN, 60)))
    return respostaApi({ erro: `Limite de ${LIMITE_MIN} requisições por minuto atingido.` }, 429, { "Retry-After": "60" });

  await prisma.chaveApi.update({ where: { id: chave.id }, data: { ultimoUso: new Date(), ultimoIp: ip } });
  return { chave, ip, userAgent: req.headers.get("user-agent")?.slice(0, 500) ?? null };
}

export async function logApi(ctx: ContextoApi, recurso: string, dados: Record<string, unknown> = {}, termoId?: string) {
  await registrarEvento({
    termoId: termoId ?? null,
    tipo: "api.consulta",
    ator: `api:${ctx.chave.nome}`,
    dados: { chave: ctx.chave.prefixo, recurso, ...dados },
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });
}

/** Países que a chave pode ver (null = todos). */
export const paisesDaChave = (c: ChaveApi) => (c.paises.length ? c.paises : null);

type TermoApi = Omit<Termo, "pdfFinal" | "tokenHash" | "textoRenderizado"> & { modelo?: Pick<TermoModelo, "versao"> | null };

/** Formato público de um termo na API (sem token, sem PDF em binário). */
export function termoParaApi(t: TermoApi, comTexto?: string) {
  const base = urlApp();
  const assinado = t.status === "ASSINADO" || t.status === "REVOGADO";
  return {
    id: t.id,
    numero: t.numero,
    pais: t.pais,
    status: t.status,
    varejo: { razaoSocial: t.razaoSocial, documento: t.docEmpresa, cidade: t.cidade, estado: t.estado },
    compartilharEstoque: t.compartilharEstoque,
    distribuidores: t.distribuidores,
    industrias: t.industrias,
    signatario: {
      nome: t.signatarioNome,
      email: t.signatarioEmail,
      documento: t.signatarioDoc,
      cargo: t.signatarioCargo,
      telefone: t.signatarioTelefone,
    },
    modeloVersao: t.modelo?.versao ?? null,
    textoHash: t.textoHash,
    ...(comTexto !== undefined ? { texto: comTexto } : {}),
    assinatura: assinado
      ? {
          assinadoEm: t.assinadoEm,
          ip: t.assinaturaIp,
          hashOriginal: t.hashOriginal,
          hashFinal: t.hashFinal,
          seladoComCertificado: t.seladoComCertificado,
          urlPdf: `${base}/api/v1/termos/${t.id}/pdf`,
          urlValidacao: `${base}/validar?hash=${t.hashFinal}`,
        }
      : null,
    revogacao: t.revogadoEm ? { revogadoEm: t.revogadoEm, motivo: t.motivoRevogacao } : null,
    criadoEm: t.criadoEm,
    atualizadoEm: t.atualizadoEm,
  };
}

/** Campos lidos do banco para a API (nunca traz PDF nem token). */
export const SELECAO_API = {
  id: true, numero: true, pais: true, status: true, razaoSocial: true, docEmpresa: true, cidade: true, estado: true,
  compartilharEstoque: true, distribuidores: true, industrias: true, signatarioNome: true, signatarioEmail: true,
  signatarioDoc: true, signatarioCargo: true, signatarioTelefone: true, modeloId: true, textoHash: true, aceiteEm: true,
  assinadoEm: true, assinaturaIp: true, assinaturaUserAgent: true, assinaturaGeo: true, hashOriginal: true, hashFinal: true,
  seladoComCertificado: true, revogadoEm: true, revogadoPor: true, motivoRevogacao: true, expiraEm: true, criadoEm: true,
  atualizadoEm: true, modelo: { select: { versao: true } },
} as const;
