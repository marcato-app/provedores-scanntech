import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { PDFDocument } from "pdf-lib";
import { renderizarModelo, camposDesconhecidos, analisar, paraHtml, CAMPOS_MODELO, type DadosModelo } from "@/lib/modelo";
import { gerarPdfTermo, anexarRegistro } from "@/lib/pdf";
import { calcularHashEvento, jsonCanonico } from "@/lib/auditoria";

const dados = Object.fromEntries(CAMPOS_MODELO.map((c) => [c, `<${c}>`])) as unknown as DadosModelo;
const br = fs.readFileSync(path.join(__dirname, "../prisma/modelos/br.md"), "utf8");
const es = fs.readFileSync(path.join(__dirname, "../prisma/modelos/es.md"), "utf8");

describe("modelo do termo", () => {
  it("os modelos só usam campos conhecidos", () => {
    expect(camposDesconhecidos(br)).toEqual([]);
    expect(camposDesconhecidos(es)).toEqual([]);
  });
  it("troca os campos e não deixa o usuário injetar marcação ou HTML", () => {
    const t = renderizarModelo("Varejo **{{razao_social}}**", { ...dados, razao_social: "ACME **x** <script>" });
    expect(t).toBe("Varejo **ACME x <script**");
    expect(paraHtml(t)).toContain("&lt;script");
    expect(paraHtml(t)).not.toContain("<script");
  });
  it("reconhece títulos, seções, caixa e itens", () => {
    const tipos = analisar(renderizarModelo(br, dados)).map((b) => b.tipo);
    expect(tipos.filter((t) => t === "titulo")).toHaveLength(2);
    expect(tipos).toContain("secao");
    expect(tipos).toContain("caixa");
    expect(tipos.filter((t) => t === "item")).toHaveLength(2);
  });
});

describe("PDF", () => {
  it("gera o termo e anexa o registro", async () => {
    const texto = renderizarModelo(br, { ...dados, razao_social: "Supermercado Ação & Cia — Ñandú ✓" });
    const original = await gerarPdfTermo({ titulo: "Teste", texto, rodape: "rodapé", data: new Date("2026-01-01T12:00:00Z") });
    const final = await anexarRegistro(
      original,
      {
        idioma: "pt", tituloDocumento: "Teste", id: "00000000-0000-0000-0000-000000000000", numero: 1, hashOriginal: "a".repeat(64),
        signatario: { nome: "Fulano", rotuloDoc: "CPF", doc: "1", email: "f@x.com", cargo: "Dono", quando: "agora" },
        eventos: [{ quando: "01 jan 2026, 09:00:00", descricao: "Evento de teste ".repeat(20) }],
        baseLegal: "Lei", urlValidacao: "https://x/validar", fuso: "America/Sao_Paulo", selado: false,
      },
      new Date("2026-01-01T12:00:00Z"),
    );
    const a = await PDFDocument.load(original);
    const b = await PDFDocument.load(final);
    expect(a.getPageCount()).toBeGreaterThanOrEqual(2);
    expect(b.getPageCount()).toBe(a.getPageCount() + 1);
  });
});

describe("log encadeado", () => {
  it("JSON canônico não depende da ordem das chaves", () => {
    expect(jsonCanonico({ b: 1, a: { d: 2, c: [3, { f: 1, e: 2 }] } })).toBe(jsonCanonico({ a: { c: [3, { e: 2, f: 1 }], d: 2 }, b: 1 }));
  });
  it("qualquer mudança altera o hash", () => {
    const base = { hashAnterior: "0".repeat(64), termoId: null, tipo: "x", ator: "a", dados: { v: 1 }, ip: null, userAgent: null, criadoEm: new Date(0) };
    const h = calcularHashEvento(base);
    expect(calcularHashEvento({ ...base, dados: { v: 2 } })).not.toBe(h);
    expect(calcularHashEvento({ ...base, hashAnterior: "1".repeat(64) })).not.toBe(h);
    expect(calcularHashEvento({ ...base })).toBe(h);
  });
});
