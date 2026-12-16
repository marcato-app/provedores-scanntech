// Usado em tempo de execução (src/lib/db.ts): aceita DATABASE_URL ou variáveis com prefixo de provedores gerenciados.
const POOLED = ["DATABASE_URL", "POSTGRES_PRISMA_URL", "POSTGRES_URL"];
const DIRETO = ["DATABASE_URL_UNPOOLED", "POSTGRES_URL_NON_POOLING"];

function achar(env, nomes) {
  for (const n of nomes) if (env[n]) return [n, env[n]];
  // Com prefixo (ex.: STORAGE_DATABASE_URL, NEON_POSTGRES_URL)
  for (const n of nomes) {
    const k = Object.keys(env).sort().find((k) => k.endsWith("_" + n) && env[k]);
    if (k) return [k, env[k]];
  }
  return [undefined, undefined];
}

export function resolverBanco(env) {
  const [origem, url] = achar(env, POOLED);
  const [, direto] = achar(env, DIRETO);
  return { origem, url, direto: direto || url };
}
