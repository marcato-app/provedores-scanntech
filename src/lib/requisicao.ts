import { headers } from "next/headers";

export interface Origem {
  ip: string | null;
  userAgent: string | null;
}

/** IP e navegador de quem fez a requisição (atrás de proxy, usa X-Forwarded-For). */
export async function origemDaRequisicao(): Promise<Origem> {
  const h = await headers();
  const xff = h.get("x-forwarded-for");
  const ip = (xff ? xff.split(",")[0] : h.get("x-real-ip"))?.trim() || null;
  return { ip, userAgent: h.get("user-agent")?.slice(0, 500) ?? null };
}
