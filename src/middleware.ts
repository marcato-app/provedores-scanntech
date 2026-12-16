import { NextResponse, type NextRequest } from "next/server";

/**
 * Camada de proteção que roda antes de toda página e API:
 * 1. Content-Security-Policy com nonce: o navegador só executa scripts gerados por este site
 *    (bloqueia injeção de script / XSS mesmo que algum dado malicioso chegue à tela).
 * 2. Rotas públicas que gravam dados (POST /api/publico/...) só aceitam chamadas vindas
 *    do próprio site (proteção contra CSRF) e com corpo pequeno.
 * 3. A API de leitura (/api/v1) não é acessível por JavaScript de outros sites (sem CORS).
 */

const DEV = process.env.NODE_ENV !== "production";
const LIMITE_CORPO = 64 * 1024; // 64 KB: o formulário inteiro tem poucos KB
const LIMITE_PDF = 20 * 1024 * 1024; // /api/publico/validar recebe o PDF assinado (a rota confere de novo)

function politica(nonce: string) {
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${DEV ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'", // atributos style={{}} do React
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-src 'self' blob:", // pré-visualização do PDF no painel
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(DEV ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");
}

function mesmaOrigem(req: NextRequest): boolean {
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") return false;
  const origem = req.headers.get("origin");
  if (!origem) return !!site; // navegador moderno sempre manda um dos dois
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return new URL(origem).host === host;
  } catch {
    return false;
  }
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const metodo = req.method.toUpperCase();
  const grava = !["GET", "HEAD", "OPTIONS"].includes(metodo);

  if (pathname.startsWith("/api/")) {
    if (pathname.startsWith("/api/publico/") && grava) {
      if (!mesmaOrigem(req)) return NextResponse.json({ erro: "Origem não permitida." }, { status: 403 });
      const tamanho = Number(req.headers.get("content-length") ?? "0");
      const limite = pathname === "/api/publico/validar" ? LIMITE_PDF : LIMITE_CORPO;
      if (tamanho > limite) return NextResponse.json({ erro: "Dados grandes demais." }, { status: 413 });
    }
    if (pathname.startsWith("/api/v1/") && metodo !== "GET" && metodo !== "HEAD")
      return NextResponse.json({ erro: "A API é somente leitura." }, { status: 405, headers: { Allow: "GET" } });
    return NextResponse.next();
  }

  const nonce = btoa(crypto.randomUUID());
  const csp = politica(nonce);
  const cab = new Headers(req.headers);
  cab.set("x-nonce", nonce);
  cab.set("content-security-policy", csp); // o Next lê daqui e aplica o nonce nos próprios scripts
  const res = NextResponse.next({ request: { headers: cab } });
  res.headers.set("Content-Security-Policy", csp);
  return res;
}

export const config = {
  matcher: [
    {
      source: "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|woff2?)$).*)",
      missing: [{ type: "header", key: "next-router-prefetch" }],
    },
  ],
};
