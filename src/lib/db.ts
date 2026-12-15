import { PrismaClient } from "@prisma/client";

/** Conexão via pooler (ex.: Neon "-pooler"): desliga prepared statements, como o Prisma recomenda. */
function urlBanco(): string | undefined {
  const u = process.env.DATABASE_URL;
  if (!u || !/-pooler\.|pgbouncer|:6543\//.test(u) || /[?&]pgbouncer=/.test(u)) return u;
  return u + (u.includes("?") ? "&" : "?") + "pgbouncer=true";
}

const g = globalThis as unknown as { prisma?: PrismaClient };

export const prisma = g.prisma ?? new PrismaClient({ datasourceUrl: urlBanco() });
if (process.env.NODE_ENV !== "production") g.prisma = prisma;
