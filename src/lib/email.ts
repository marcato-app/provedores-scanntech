import nodemailer from "nodemailer";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { lerConfigs } from "./config";

export interface Anexo {
  nome: string;
  conteudo: Uint8Array;
  tipo: string;
}

export interface Mensagem {
  para: string | string[];
  assunto: string;
  texto: string;
  html: string;
  anexos?: Anexo[];
  responderPara?: string;
}

async function transporte() {
  const c = await lerConfigs(["smtpHost", "smtpPorta", "smtpUsuario", "smtpSenha", "smtpRemetente"]);
  const host = c.smtpHost || process.env.SMTP_HOST || "";
  const remetente = c.smtpRemetente || process.env.SMTP_FROM || "Scanntech <nao-responda@scanntech.com>";
  if (!host) return { t: null, remetente };
  const porta = Number(c.smtpPorta || process.env.SMTP_PORT || 587);
  const usuario = c.smtpUsuario || process.env.SMTP_USER || "";
  const senha = c.smtpSenha || process.env.SMTP_PASS || "";
  const t = nodemailer.createTransport({
    host,
    port: porta,
    secure: porta === 465,
    auth: usuario ? { user: usuario, pass: senha } : undefined,
  });
  return { t, remetente };
}

/**
 * Envia por SMTP. Sem SMTP configurado (ambiente de teste), grava o e-mail em .eml
 * na pasta MAIL_OUTBOX_DIR para conferência.
 */
export async function enviarEmail(m: Mensagem): Promise<{ id: string; modo: "smtp" | "arquivo" }> {
  const { t, remetente } = await transporte();
  const dados = {
    from: remetente,
    to: m.para,
    subject: m.assunto,
    text: m.texto,
    html: m.html,
    replyTo: m.responderPara,
    attachments: (m.anexos ?? []).map((a) => ({ filename: a.nome, content: Buffer.from(a.conteudo), contentType: a.tipo })),
  };
  if (t) {
    const r = await t.sendMail(dados);
    return { id: r.messageId, modo: "smtp" };
  }
  const arquivo = nodemailer.createTransport({ streamTransport: true, buffer: true, newline: "unix" });
  const r = await arquivo.sendMail(dados);
  const nome = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 8)}.eml`;
  let pasta = process.env.MAIL_OUTBOX_DIR || "./mail-outbox";
  try {
    await fs.mkdir(pasta, { recursive: true });
    await fs.writeFile(path.join(pasta, nome), r.message as Buffer);
  } catch {
    // Disco somente leitura (ex.: contêiner): usa a pasta temporária.
    pasta = path.join(os.tmpdir(), "mail-outbox");
    await fs.mkdir(pasta, { recursive: true });
    await fs.writeFile(path.join(pasta, nome), r.message as Buffer);
  }
  console.info(`[email] SMTP não configurado; gravado em ${path.join(pasta, nome)} (para: ${[m.para].flat().join(", ")})`);
  return { id: nome, modo: "arquivo" };
}

export async function testarEmail(para: string) {
  return enviarEmail({
    para,
    assunto: "Teste de envio · Termos de Autorização Scanntech",
    texto: "Se você recebeu esta mensagem, o envio de e-mails está funcionando.",
    html: layoutEmail("Teste de envio", "<p>Se você recebeu esta mensagem, o envio de e-mails está funcionando.</p>"),
  });
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const escHtml = esc;

/** Moldura do e-mail com a identidade da landing (azul, amarelo, fonte Sora com fallback). */
export function layoutEmail(titulo: string, corpo: string): string {
  return `<div style="background:#f4f6f8;padding:24px 0;font-family:Sora,Arial,Helvetica,sans-serif;color:#4a4a49">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden">
    <div style="background:#054fe1;padding:18px 24px;color:#ffffff;font-size:20px;font-weight:bold">scanntech</div>
    <div style="height:6px;background:#ff6e3b"></div>
    <div style="padding:24px">
      <h1 style="font-size:20px;color:#054fe1;margin:0 0 16px">${esc(titulo)}</h1>
      ${corpo}
    </div>
    <div style="padding:16px 24px;font-size:12px;color:#8a8a8a;border-top:1px solid #eeeeee">Mensagem automática. Não responda este e-mail.</div>
  </div>
</div>`;
}
