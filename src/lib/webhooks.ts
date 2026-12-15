import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { after } from "next/server";
import { prisma } from "./db";
import { descriptografar } from "./seguranca";
import { registrarEvento } from "./auditoria";
import { modoTeste } from "./ambiente";
import { SELECAO_API, termoParaApi } from "./apiLeitura";

/**
 * Avisos automáticos (webhooks): quando um termo é assinado ou revogado, a Scanntech
 * faz um POST para a URL cadastrada. O corpo vai assinado com HMAC-SHA256:
 *   X-Scanntech-Assinatura: t=<unix>,v1=<hex(hmac(segredo, `${t}.${corpo}`))>
 * Quem recebe confere a assinatura e recusa envios com mais de 5 minutos.
 */

export const EVENTOS_WEBHOOK = ["termo.assinado", "termo.revogado"] as const;
export type EventoWebhook = (typeof EVENTOS_WEBHOOK)[number];

function ipPrivado(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
  }
  const v = ip.toLowerCase();
  if (v.startsWith("::ffff:")) return ipPrivado(v.slice(7));
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80");
}

/** Só HTTPS para endereços públicos (evita que o servidor seja usado para acessar a rede interna). */
export async function validarUrlWebhook(url: string): Promise<string | null> {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "URL inválida.";
  }
  const local = modoTeste() || process.env.NODE_ENV !== "production";
  if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return "Use uma URL https://.";
  if (u.username || u.password) return "Não coloque usuário/senha na URL.";
  if (local) return null;
  try {
    const ips = await dns.lookup(u.hostname, { all: true });
    if (!ips.length || ips.some((r) => ipPrivado(r.address))) return "A URL aponta para um endereço interno/privado.";
  } catch {
    return "Não foi possível resolver o endereço.";
  }
  return null;
}

export function assinarCorpo(segredo: string, corpo: string, t = Math.floor(Date.now() / 1000)) {
  const v1 = crypto.createHmac("sha256", segredo).update(`${t}.${corpo}`).digest("hex");
  return `t=${t},v1=${v1}`;
}

async function enviarUm(w: { id: string; nome: string; url: string; segredo: string }, evento: string, corpo: string, termoId: string | null) {
  const erroUrl = await validarUrlWebhook(w.url);
  let status = erroUrl ?? "";
  if (!erroUrl) {
    const segredo = descriptografar(w.segredo);
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      try {
        const r = await fetch(w.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": "Scanntech-Termos-Webhook/1",
            "X-Scanntech-Evento": evento,
            "X-Scanntech-Assinatura": assinarCorpo(segredo, corpo),
          },
          body: corpo,
          redirect: "manual",
          signal: AbortSignal.timeout(10_000),
        });
        status = `HTTP ${r.status}`;
        if (r.ok) break;
      } catch (e) {
        status = (e as Error).message.slice(0, 200);
      }
      if (tentativa < 3) await new Promise((ok) => setTimeout(ok, tentativa * 2000));
    }
  }
  const ok = /^HTTP 2\d\d$/.test(status);
  await prisma.webhook.update({ where: { id: w.id }, data: { ultimoEnvio: new Date(), ultimoStatus: status } });
  await registrarEvento({ termoId, tipo: ok ? "webhook.enviado" : "webhook.falha", ator: "sistema", dados: { webhook: w.nome, evento, status } });
  return { ok, status };
}

/** Dispara os webhooks cadastrados para o evento. Nunca lança erro (não pode atrapalhar a assinatura). */
export async function dispararWebhooks(evento: EventoWebhook, termoId: string) {
  try {
    const t = await prisma.termo.findUnique({ where: { id: termoId }, select: SELECAO_API });
    if (!t) return;
    const ganchos = await prisma.webhook.findMany({ where: { ativo: true, eventos: { has: evento } } });
    const alvo = ganchos.filter((w) => !w.paises.length || w.paises.includes(t.pais));
    if (!alvo.length) return;
    const corpo = JSON.stringify({ evento, enviadoEm: new Date().toISOString(), termo: termoParaApi(t) });
    await Promise.all(alvo.map((w) => enviarUm(w, evento, corpo, termoId)));
  } catch (e) {
    console.error("[webhook]", e);
  }
}

/** Envio de teste a partir do painel. */
export async function testarWebhook(id: string) {
  const w = await prisma.webhook.findUniqueOrThrow({ where: { id } });
  const corpo = JSON.stringify({ evento: "teste", enviadoEm: new Date().toISOString(), termo: null });
  return enviarUm(w, "teste", corpo, null);
}

/** Agenda o disparo para depois da resposta (não atrasa quem está assinando). */
export function agendarWebhooks(evento: EventoWebhook, termoId: string) {
  try {
    after(() => dispararWebhooks(evento, termoId));
  } catch {
    void dispararWebhooks(evento, termoId); // fora de uma requisição (scripts/testes)
  }
}
