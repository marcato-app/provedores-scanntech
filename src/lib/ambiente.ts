import crypto from "node:crypto";

/**
 * Modo de teste (APP_ENV=teste): para homologação, por exemplo na Vercel.
 * - libera o login sem SSO, e qualquer e-mail dos domínios permitidos entra como admin;
 * - sem SMTP configurado, o código de assinatura aparece na tela;
 * - os segredos, se não forem informados, são derivados do DATABASE_URL.
 * NUNCA use em produção.
 */
export const modoTeste = () => process.env.APP_ENV === "teste";

/** Segredo do app: APP_SECRET, ou AUTH_SECRET, ou (só em modo teste) derivado do DATABASE_URL. */
export function segredoApp(): string | undefined {
  const s = process.env.APP_SECRET || process.env.AUTH_SECRET;
  if (s && s.length >= 32) return s;
  if (modoTeste() && process.env.DATABASE_URL)
    return crypto.createHash("sha256").update(`termos-teste:${process.env.DATABASE_URL}`).digest("hex");
  return undefined;
}

/** Endereço público: APP_URL, ou o domínio que a Vercel informa. */
export function urlApp(): string {
  const v = process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
  return (process.env.APP_URL || (v ? `https://${v}` : "")).replace(/\/+$/, "");
}
