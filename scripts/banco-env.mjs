// Descobre a URL do banco mesmo quando a integração (Neon/Vercel) cria as variáveis com prefixo.
// Imprime "export ..." para o shell.
import { resolverBanco } from "../src/lib/banco-url.mjs";
const r = resolverBanco(process.env);
const q = (s) => "'" + String(s ?? "").replace(/'/g, "'\\''") + "'";
console.log(`export DATABASE_URL=${q(r.url)} DATABASE_URL_DIRETO=${q(r.direto)} BANCO_ORIGEM=${q(r.origem)}`);
