import crypto from "node:crypto";
import { segredoApp } from "./ambiente";

function segredo(): string {
  const s = segredoApp();
  if (!s) throw new Error("APP_SECRET ausente ou curto demais (mínimo 32 caracteres).");
  return s;
}

export const sha256 = (dados: string | Uint8Array | Buffer) =>
  crypto.createHash("sha256").update(dados).digest("hex");

/** HMAC para guardar tokens e códigos sem guardar o valor em si. */
export const hmac = (valor: string) => crypto.createHmac("sha256", segredo()).update(valor).digest("hex");

export const iguais = (a: string, b: string) => {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

export const tokenAleatorio = (bytes = 32) => crypto.randomBytes(bytes).toString("base64url");

/** Código numérico de 6 dígitos. */
export const codigoNumerico = () => crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");

function chaveCripto(): Buffer {
  return crypto.createHash("sha256").update("config:" + segredo()).digest();
}

/** AES-256-GCM. Formato: v1.<iv>.<tag>.<dados> (base64url). */
export function criptografar(texto: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", chaveCripto(), iv);
  const dados = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), dados.toString("base64url")].join(".");
}

export function descriptografar(valor: string): string {
  const [v, iv, tag, dados] = valor.split(".");
  if (v !== "v1") throw new Error("Formato de valor criptografado desconhecido.");
  const d = crypto.createDecipheriv("aes-256-gcm", chaveCripto(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(dados, "base64url")), d.final()]).toString("utf8");
}
