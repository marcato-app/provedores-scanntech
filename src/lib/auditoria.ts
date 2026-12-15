import { Prisma } from "@prisma/client";
import { prisma } from "./db";
import { sha256 } from "./seguranca";

const GENESIS = "0".repeat(64);
const TRAVA_CADEIA = 7_310_001; // chave do pg_advisory_xact_lock

export interface NovoEvento {
  termoId?: string | null;
  tipo: string;
  ator: string;
  dados?: Record<string, unknown>;
  ip?: string | null;
  userAgent?: string | null;
}

/** JSON com chaves em ordem, para o hash ser sempre o mesmo. */
export function jsonCanonico(v: unknown): string {
  if (v === null || typeof v !== "object") return JSON.stringify(v ?? null);
  if (Array.isArray(v)) return "[" + v.map(jsonCanonico).join(",") + "]";
  const o = v as Record<string, unknown>;
  return (
    "{" +
    Object.keys(o)
      .filter((k) => o[k] !== undefined)
      .sort()
      .map((k) => JSON.stringify(k) + ":" + jsonCanonico(o[k]))
      .join(",") +
    "}"
  );
}

export function calcularHashEvento(e: {
  hashAnterior: string;
  termoId: string | null;
  tipo: string;
  ator: string;
  dados: unknown;
  ip: string | null;
  userAgent: string | null;
  criadoEm: Date;
}): string {
  return sha256(
    jsonCanonico({
      a: e.hashAnterior,
      t: e.termoId,
      ti: e.tipo,
      at: e.ator,
      d: e.dados,
      ip: e.ip,
      ua: e.userAgent,
      c: e.criadoEm.toISOString(),
    }),
  );
}

type Tx = Prisma.TransactionClient;

/** Registra um evento no fim da cadeia. Use dentro de uma transação quando houver outras gravações. */
export async function registrarEvento(ev: NovoEvento, tx?: Tx) {
  const executar = async (t: Tx) => {
    await t.$executeRaw`SELECT pg_advisory_xact_lock(${TRAVA_CADEIA})`;
    const ultimo = await t.eventoAuditoria.findFirst({ orderBy: { id: "desc" }, select: { hash: true } });
    const base = {
      termoId: ev.termoId ?? null,
      tipo: ev.tipo,
      ator: ev.ator,
      dados: (ev.dados ?? {}) as Prisma.InputJsonValue,
      ip: ev.ip ?? null,
      userAgent: ev.userAgent ?? null,
      criadoEm: new Date(),
      hashAnterior: ultimo?.hash ?? GENESIS,
    };
    const hash = calcularHashEvento({ ...base, dados: ev.dados ?? {} });
    return t.eventoAuditoria.create({ data: { ...base, hash } });
  };
  return tx ? executar(tx) : prisma.$transaction(executar);
}

export interface ResultadoVerificacao {
  ok: boolean;
  total: number;
  primeiroErro?: { id: string; motivo: string };
}

/** Recalcula toda a cadeia e aponta o primeiro evento adulterado, se houver. */
export async function verificarCadeia(): Promise<ResultadoVerificacao> {
  let anterior = GENESIS;
  let total = 0;
  let cursor: bigint | undefined;
  for (;;) {
    const lote = await prisma.eventoAuditoria.findMany({
      take: 1000,
      orderBy: { id: "asc" },
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });
    if (!lote.length) break;
    for (const e of lote) {
      total++;
      if (e.hashAnterior !== anterior)
        return { ok: false, total, primeiroErro: { id: e.id.toString(), motivo: "Elo com o evento anterior quebrado (evento removido ou inserido)." } };
      const esperado = calcularHashEvento({ ...e, dados: e.dados });
      if (esperado !== e.hash)
        return { ok: false, total, primeiroErro: { id: e.id.toString(), motivo: "Conteúdo do evento foi alterado." } };
      anterior = e.hash;
    }
    cursor = lote[lote.length - 1].id;
  }
  return { ok: true, total };
}
