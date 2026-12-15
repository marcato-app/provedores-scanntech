// Países atendidos: um link para cada um (/br, /mx, /co, /uy, /ar, /pe, /cl).

export type CodigoPais = "br" | "mx" | "co" | "uy" | "ar" | "pe" | "cl";
export type Idioma = "pt" | "es";

export interface Pais {
  codigo: CodigoPais;
  nome: string;
  bandeira: string;
  idioma: Idioma;
  /** documento da empresa (varejo, indústria e distribuidor) */
  docEmpresa: { rotulo: string; exemplo: string; validar: (v: string) => boolean; formatar: (v: string) => string };
  /** documento da pessoa que assina */
  docPessoa: { rotulo: string; exemplo: string; validar: (v: string) => boolean; formatar: (v: string) => string };
  regiao: { rotulo: string; opcoes?: string[] };
  /** leis citadas no manifesto de assinatura */
  baseLegal: string;
  fusoHorario: string;
}

const digitos = (v: string) => v.replace(/\D/g, "");
const alnum = (v: string) => v.replace(/[^0-9a-zA-Z]/g, "").toUpperCase();
const todosIguais = (d: string) => /^(\d)\1+$/.test(d);

// ---------- Brasil ----------
export function validarCPF(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 11 || todosIguais(d)) return false;
  const calc = (n: number) => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Number(d[i]) * (n + 1 - i);
    const r = (s * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return calc(9) === Number(d[9]) && calc(10) === Number(d[10]);
}

export function validarCNPJ(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 14 || todosIguais(d)) return false;
  const calc = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0);
    const r = s % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return calc(12) === Number(d[12]) && calc(13) === Number(d[13]);
}

const fmtCPF = (v: string) => {
  const d = digitos(v);
  return d.length === 11 ? d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4") : v.trim();
};
const fmtCNPJ = (v: string) => {
  const d = digitos(v);
  return d.length === 14 ? d.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5") : v.trim();
};

// ---------- Chile (RUT / RUN, módulo 11) ----------
export function validarRUTChile(v: string): boolean {
  const s = alnum(v);
  if (s.length < 8 || s.length > 9) return false;
  const corpo = s.slice(0, -1);
  const dv = s.slice(-1);
  if (!/^\d+$/.test(corpo)) return false;
  let soma = 0;
  let mult = 2;
  for (let i = corpo.length - 1; i >= 0; i--) {
    soma += Number(corpo[i]) * mult;
    mult = mult === 7 ? 2 : mult + 1;
  }
  const r = 11 - (soma % 11);
  const esperado = r === 11 ? "0" : r === 10 ? "K" : String(r);
  return dv === esperado;
}
const fmtRUTChile = (v: string) => {
  const s = alnum(v);
  if (s.length < 2) return v.trim();
  const corpo = s.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${corpo}-${s.slice(-1)}`;
};

// ---------- Argentina (CUIT / CUIL, módulo 11) ----------
export function validarCUIT(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0);
  let dv = 11 - (s % 11);
  if (dv === 11) dv = 0;
  if (dv === 10) dv = 9;
  return dv === Number(d[10]);
}
const fmtCUIT = (v: string) => {
  const d = digitos(v);
  return d.length === 11 ? d.replace(/(\d{2})(\d{8})(\d)/, "$1-$2-$3") : v.trim();
};

// ---------- Peru (RUC, módulo 11) ----------
export function validarRUC(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 11 || !/^(10|15|16|17|20)/.test(d)) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0);
  let dv = 11 - (s % 11);
  if (dv === 10) dv = 0;
  if (dv === 11) dv = 1;
  return dv === Number(d[10]);
}

// ---------- Uruguai (RUT 12 dígitos, CI com dígito verificador) ----------
export function validarRUTUruguai(v: string): boolean {
  const d = digitos(v);
  if (d.length !== 12) return false;
  const pesos = [4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0);
  let dv = 11 - (s % 11);
  if (dv === 11) dv = 0;
  if (dv === 10) return false;
  return dv === Number(d[11]);
}
export function validarCIUruguai(v: string): boolean {
  const d = digitos(v).padStart(8, "0");
  if (d.length !== 8) return false;
  const pesos = [2, 9, 8, 7, 6, 3, 4];
  const s = pesos.reduce((acc, p, i) => acc + Number(d[i]) * p, 0);
  return (10 - (s % 10)) % 10 === Number(d[7]);
}

// ---------- Colômbia (NIT com DV opcional) ----------
export function validarNIT(v: string): boolean {
  const d = digitos(v);
  if (d.length < 9 || d.length > 10) return false;
  if (d.length === 9) return true; // sem dígito de verificação
  const corpo = d.slice(0, 9);
  const pesos = [41, 37, 29, 23, 19, 17, 13, 7, 3];
  const s = pesos.reduce((acc, p, i) => acc + Number(corpo[i]) * p, 0);
  const r = s % 11;
  const dv = r > 1 ? 11 - r : r;
  return dv === Number(d[9]);
}

const generico = (min: number, max: number, re = /^[0-9]+$/) => (v: string) => {
  const s = alnum(v);
  return s.length >= min && s.length <= max && re.test(s);
};
const limpo = (v: string) => v.trim().toUpperCase();

const UFS = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI",
  "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
];

export const PAISES: Record<CodigoPais, Pais> = {
  br: {
    codigo: "br",
    nome: "Brasil",
    bandeira: "🇧🇷",
    idioma: "pt",
    docEmpresa: { rotulo: "CNPJ", exemplo: "00.000.000/0000-00", validar: validarCNPJ, formatar: fmtCNPJ },
    docPessoa: { rotulo: "CPF", exemplo: "000.000.000-00", validar: validarCPF, formatar: fmtCPF },
    regiao: { rotulo: "Estado (UF)", opcoes: UFS },
    baseLegal:
      "Medida Provisória nº 2.200-2/2001 (art. 10, § 2º), Lei nº 14.063/2020, art. 219 do Código Civil e Lei nº 13.709/2018 (LGPD)",
    fusoHorario: "America/Sao_Paulo",
  },
  mx: {
    codigo: "mx",
    nome: "México",
    bandeira: "🇲🇽",
    idioma: "es",
    docEmpresa: {
      rotulo: "RFC",
      exemplo: "ABC010101AB1",
      validar: generico(12, 13, /^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/),
      formatar: limpo,
    },
    docPessoa: {
      rotulo: "CURP",
      exemplo: "AAAA000101HDFAAA01",
      validar: generico(18, 18, /^[A-Z]{4}\d{6}[HM][A-Z]{5}[A-Z0-9]\d$/),
      formatar: limpo,
    },
    regiao: { rotulo: "Estado" },
    baseLegal:
      "Código de Comercio (arts. 89 a 114), NOM-151-SCFI-2016 y Ley Federal de Protección de Datos Personales en Posesión de los Particulares",
    fusoHorario: "America/Mexico_City",
  },
  co: {
    codigo: "co",
    nome: "Colombia",
    bandeira: "🇨🇴",
    idioma: "es",
    docEmpresa: { rotulo: "NIT", exemplo: "900123456-7", validar: validarNIT, formatar: limpo },
    docPessoa: { rotulo: "Cédula de ciudadanía", exemplo: "1020304050", validar: generico(6, 10), formatar: limpo },
    regiao: { rotulo: "Departamento" },
    baseLegal: "Ley 527 de 1999, Decreto 2364 de 2012 (compilado en el Decreto 1074 de 2015) y Ley 1581 de 2012",
    fusoHorario: "America/Bogota",
  },
  uy: {
    codigo: "uy",
    nome: "Uruguay",
    bandeira: "🇺🇾",
    idioma: "es",
    docEmpresa: { rotulo: "RUT", exemplo: "210000000012", validar: validarRUTUruguai, formatar: limpo },
    docPessoa: { rotulo: "Cédula de identidad", exemplo: "1.234.567-2", validar: validarCIUruguai, formatar: limpo },
    regiao: { rotulo: "Departamento" },
    baseLegal: "Ley 18.600 de Documento Electrónico y Firma Electrónica y Ley 18.331 de Protección de Datos Personales",
    fusoHorario: "America/Montevideo",
  },
  ar: {
    codigo: "ar",
    nome: "Argentina",
    bandeira: "🇦🇷",
    idioma: "es",
    docEmpresa: { rotulo: "CUIT", exemplo: "30-12345678-9", validar: validarCUIT, formatar: fmtCUIT },
    docPessoa: { rotulo: "DNI", exemplo: "12345678", validar: generico(7, 8), formatar: limpo },
    regiao: { rotulo: "Provincia" },
    baseLegal:
      "Ley 25.506 de Firma Digital, arts. 286 a 288 del Código Civil y Comercial de la Nación y Ley 25.326 de Protección de los Datos Personales",
    fusoHorario: "America/Argentina/Buenos_Aires",
  },
  pe: {
    codigo: "pe",
    nome: "Perú",
    bandeira: "🇵🇪",
    idioma: "es",
    docEmpresa: { rotulo: "RUC", exemplo: "20123456789", validar: validarRUC, formatar: limpo },
    docPessoa: { rotulo: "DNI", exemplo: "12345678", validar: generico(8, 8), formatar: limpo },
    regiao: { rotulo: "Departamento" },
    baseLegal: "Ley 27269 de Firmas y Certificados Digitales, su Reglamento y Ley 29733 de Protección de Datos Personales",
    fusoHorario: "America/Lima",
  },
  cl: {
    codigo: "cl",
    nome: "Chile",
    bandeira: "🇨🇱",
    idioma: "es",
    docEmpresa: { rotulo: "RUT", exemplo: "76.123.456-7", validar: validarRUTChile, formatar: fmtRUTChile },
    docPessoa: { rotulo: "RUN", exemplo: "12.345.678-5", validar: validarRUTChile, formatar: fmtRUTChile },
    regiao: { rotulo: "Región" },
    baseLegal: "Ley 19.799 sobre Documentos Electrónicos y Firma Electrónica y Ley 19.628 sobre Protección de la Vida Privada",
    fusoHorario: "America/Santiago",
  },
};

export const CODIGOS_PAIS = Object.keys(PAISES) as CodigoPais[];

export function obterPais(codigo: string): Pais | null {
  return (PAISES as Record<string, Pais>)[codigo?.toLowerCase()] ?? null;
}
