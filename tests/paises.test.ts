import { describe, it, expect } from "vitest";
import { validarCPF, validarCNPJ, validarRUTChile, validarCUIT, validarRUC, validarRUTUruguai, validarCIUruguai, validarNIT, PAISES } from "@/lib/paises";

describe("documentos", () => {
  it("Brasil: CPF e CNPJ do termo de exemplo", () => {
    expect(validarCPF("529.982.247-25")).toBe(true);
    expect(validarCPF("529.982.247-26")).toBe(false);
    expect(validarCPF("111.111.111-11")).toBe(false);
    expect(validarCNPJ("00.508.070/0003-17")).toBe(true);
    expect(validarCNPJ("18.147.500/0001-16")).toBe(true);
    expect(validarCNPJ("18.147.500/0001-17")).toBe(false);
    expect(PAISES.br.docEmpresa.formatar("00508070000317")).toBe("00.508.070/0003-17");
  });
  it("Chile: RUT", () => {
    expect(validarRUTChile("12.345.678-5")).toBe(true);
    expect(validarRUTChile("12.345.678-K")).toBe(false);
    expect(PAISES.cl.docPessoa.formatar("123456785")).toBe("12.345.678-5");
  });
  it("Argentina: CUIT", () => {
    expect(validarCUIT("20-12345678-6")).toBe(true);
    expect(validarCUIT("20-12345678-5")).toBe(false);
  });
  it("Peru: RUC", () => {
    expect(validarRUC("20100047218")).toBe(true);
    expect(validarRUC("20100047219")).toBe(false);
  });
  it("Uruguai: RUT e CI", () => {
    expect(validarRUTUruguai("211003420017")).toBe(true);
    expect(validarRUTUruguai("211003420018")).toBe(false);
    expect(validarCIUruguai("1.234.567-2")).toBe(true);
    expect(validarCIUruguai("1.234.567-3")).toBe(false);
  });
  it("Colômbia: NIT", () => {
    expect(validarNIT("900123456-8")).toBe(true);
    expect(validarNIT("900123456-7")).toBe(false);
    expect(validarNIT("900123456")).toBe(true);
  });
  it("México: RFC e CURP pelo formato", () => {
    expect(PAISES.mx.docEmpresa.validar("BIM011108DJ5")).toBe(true);
    expect(PAISES.mx.docEmpresa.validar("123")).toBe(false);
    expect(PAISES.mx.docPessoa.validar("GODE561231HDFRRN09")).toBe(true);
  });
});
