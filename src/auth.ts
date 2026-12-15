import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import type { Provider } from "next-auth/providers";
import { modoTeste, segredoApp } from "@/lib/ambiente";

/**
 * Login do painel interno pelo SSO Scanntech (OpenID Connect genérico: Microsoft Entra ID,
 * Google Workspace, Okta, Keycloak...). Configure AUTH_OIDC_ISSUER / AUTH_OIDC_ID / AUTH_OIDC_SECRET.
 * Os papéis (admin/leitor) ficam no banco; veja src/lib/acesso.ts.
 */
const provedores: Provider[] = [];

if (process.env.AUTH_OIDC_ISSUER && process.env.AUTH_OIDC_ID) {
  provedores.push({
    id: "sso",
    name: process.env.AUTH_OIDC_NAME || "SSO Scanntech",
    type: "oidc",
    issuer: process.env.AUTH_OIDC_ISSUER,
    clientId: process.env.AUTH_OIDC_ID,
    clientSecret: process.env.AUTH_OIDC_SECRET,
    authorization: { params: { scope: "openid email profile" } },
    checks: ["pkce", "state"],
  });
}

/** Login sem SSO, só para testes: fora de produção, ou com APP_ENV=teste num servidor de homologação. */
export const loginTesteHabilitado =
  modoTeste() || (process.env.AUTH_DEV_LOGIN === "true" && process.env.NODE_ENV !== "production");

if (loginTesteHabilitado) {
  provedores.push(
    Credentials({
      id: "teste",
      name: "Login de teste (sem SSO)",
      credentials: { email: { label: "E-mail", type: "email" } },
      async authorize(c) {
        const email = String(c?.email ?? "").trim().toLowerCase();
        return email.includes("@") ? { id: email, email, name: email.split("@")[0] } : null;
      },
    }),
  );
}

export function dominioPermitido(email: string | null | undefined): boolean {
  if (!email) return false;
  const dominios = (process.env.ALLOWED_EMAIL_DOMAINS || "scanntech.com")
    .split(",")
    .map((d) => d.trim().toLowerCase())
    .filter(Boolean);
  const d = email.toLowerCase().split("@")[1];
  return !!d && dominios.includes(d);
}

const config: NextAuthConfig = {
  providers: provedores,
  secret: process.env.AUTH_SECRET || segredoApp(),
  session: { strategy: "jwt", maxAge: 8 * 60 * 60 },
  pages: { signIn: "/admin/entrar", error: "/admin/entrar" },
  trustHost: true,
  callbacks: {
    signIn({ user }) {
      return dominioPermitido(user.email);
    },
    jwt({ token, user }) {
      if (user?.email) token.email = user.email.toLowerCase();
      return token;
    },
    session({ session, token }) {
      if (token.email && session.user) session.user.email = token.email as string;
      return session;
    },
  },
};

export const { handlers, auth, signIn, signOut } = NextAuth(config);
export const provedoresDisponiveis = provedores.map((p) => {
  const x = typeof p === "function" ? p() : p;
  const o = (x as { options?: { id?: string; name?: string } }).options;
  return { id: o?.id ?? x.id, nome: o?.name ?? x.name };
});
