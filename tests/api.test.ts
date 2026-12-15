import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { gerarChave } from "../src/lib/apiLeitura";
import { assinarCorpo } from "../src/lib/webhooks";
import { sha256 } from "../src/lib/seguranca";

describe("API de leitura", () => {
  it("gera chave com prefixo e guarda só o hash", () => {
    const k = gerarChave();
    expect(k.valor).toMatch(/^sct_[A-Za-z0-9_-]{43}$/);
    expect(k.hash).toBe(sha256(k.valor));
    expect(k.valor.startsWith(k.prefixo)).toBe(true);
    expect(gerarChave().valor).not.toBe(k.valor);
  });

  it("assina o webhook com HMAC conferível por quem recebe", () => {
    const corpo = JSON.stringify({ evento: "termo.assinado" });
    const cab = assinarCorpo("whsec_teste", corpo, 1_700_000_000);
    const [t, v1] = cab.split(",").map((p) => p.split("=")[1]);
    expect(t).toBe("1700000000");
    expect(v1).toBe(crypto.createHmac("sha256", "whsec_teste").update(`${t}.${corpo}`).digest("hex"));
  });
});
