import { prisma } from "./db";
import { criptografar, descriptografar } from "./seguranca";
import type { CodigoPais } from "./paises";

/**
 * Configurações editáveis pelo painel. As marcadas como secretas são gravadas
 * criptografadas e nunca voltam para o navegador.
 */
export const CHAVES = {
  // Odoo
  odooUrl: { secreto: false, padrao: "https://br-odoo-crm-2-test.scanntech.com" },
  odooBanco: { secreto: false, padrao: "" },
  // rest (API REST Scanntech /rest_api, chave no X-API-KEY) | json2 (Odoo 19+) | jsonrpc (até o 18)
  odooProtocolo: { secreto: false, padrao: "rest" },
  /** API REST: endpoints com a lista completa de indústrias e de distribuidores */
  odooEndpointIndustria: { secreto: false, padrao: "sc_industria" },
  odooEndpointDistribuidor: { secreto: false, padrao: "sc_distribuidor" },
  /** API REST: países atendidos por este Odoo (códigos separados por vírgula) */
  odooPaises: { secreto: false, padrao: "br" },
  odooUsuario: { secreto: false, padrao: "" }, // só para jsonrpc
  odooChave: { secreto: true, padrao: "" },
  odooModelo: { secreto: false, padrao: "res.partner" },
  odooCampoNome: { secreto: false, padrao: "name" },
  odooCampoDoc: { secreto: false, padrao: "vat" },
  /** domínio Odoo (JSON) para indústrias, com {pais} trocado pelo código do país em maiúsculas */
  odooDominioIndustria: { secreto: false, padrao: '[["is_company","=",true],["category_id.name","=","Industria"],["country_id.code","=","{pais}"]]' },
  odooDominioDistribuidor: { secreto: false, padrao: '[["is_company","=",true],["category_id.name","=","Distribuidor"],["country_id.code","=","{pais}"]]' },
  // E-mail (se vazio, usa as variáveis SMTP_* do ambiente)
  smtpHost: { secreto: false, padrao: "" },
  smtpPorta: { secreto: false, padrao: "587" },
  smtpUsuario: { secreto: false, padrao: "" },
  smtpSenha: { secreto: true, padrao: "" },
  smtpRemetente: { secreto: false, padrao: "" },
  // Certificado para selar o PDF (PAdES): .p12/.pfx em base64 + senha
  certificadoP12: { secreto: true, padrao: "" },
  certificadoSenha: { secreto: true, padrao: "" },
  certificadoNome: { secreto: false, padrao: "" },
  // Validade do link de preenchimento (dias)
  validadeDias: { secreto: false, padrao: "30" },
} as const;

export type ChaveConfig = keyof typeof CHAVES;

export async function lerConfig(chave: ChaveConfig): Promise<string> {
  const linha = await prisma.configuracao.findUnique({ where: { chave } });
  if (!linha) return CHAVES[chave].padrao;
  return linha.secreto ? descriptografar(linha.valor) : linha.valor;
}

export async function lerConfigs<K extends ChaveConfig>(chaves: K[]): Promise<Record<K, string>> {
  const linhas = await prisma.configuracao.findMany({ where: { chave: { in: chaves } } });
  const mapa = new Map(linhas.map((l) => [l.chave, l]));
  const r = {} as Record<K, string>;
  for (const c of chaves) {
    const l = mapa.get(c);
    r[c] = !l ? CHAVES[c].padrao : l.secreto ? descriptografar(l.valor) : l.valor;
  }
  return r;
}

/** Para o painel: valores não secretos e só "preenchido sim/não" dos secretos. */
export async function configParaPainel(): Promise<Record<string, { valor: string; secreto: boolean; preenchido: boolean }>> {
  const linhas = await prisma.configuracao.findMany();
  const mapa = new Map(linhas.map((l) => [l.chave, l]));
  const r: Record<string, { valor: string; secreto: boolean; preenchido: boolean }> = {};
  for (const [c, def] of Object.entries(CHAVES)) {
    const l = mapa.get(c);
    r[c] = def.secreto
      ? { valor: "", secreto: true, preenchido: !!l && l.valor !== "" }
      : { valor: l ? l.valor : def.padrao, secreto: false, preenchido: !!l };
  }
  return r;
}

export async function gravarConfig(chave: ChaveConfig, valor: string, autor: string) {
  const secreto = CHAVES[chave].secreto;
  const armazenado = secreto && valor !== "" ? criptografar(valor) : valor;
  await prisma.configuracao.upsert({
    where: { chave },
    create: { chave, valor: armazenado, secreto, atualizadoPor: autor },
    update: { valor: armazenado, secreto, atualizadoPor: autor },
  });
}

// ---------- Dados por país (entidade Scanntech e e-mails que recebem cópia) ----------

export interface ConfigPais {
  ativo: boolean;
  empresaScanntech: string;
  docScanntech: string;
  cidadeScanntech: string;
  estadoScanntech: string;
  emailsCopia: string[]; // recebem o PDF assinado
  contatoEmail: string;
  contatoTelefone: string;
}

const PADRAO_PAIS: Record<CodigoPais, ConfigPais> = {
  br: {
    ativo: true,
    empresaScanntech: "SCANNTECH BRASIL AUTOMAÇÃO COMERCIAL LTDA",
    docScanntech: "18.147.500/0001-16",
    cidadeScanntech: "São Paulo",
    estadoScanntech: "São Paulo",
    emailsCopia: [],
    contatoEmail: "posvenda@scanntech.com",
    contatoTelefone: "+55 (11) 3027-1700",
  },
  mx: { ativo: true, empresaScanntech: "", docScanntech: "", cidadeScanntech: "", estadoScanntech: "", emailsCopia: [], contatoEmail: "", contatoTelefone: "" },
  co: { ativo: true, empresaScanntech: "", docScanntech: "", cidadeScanntech: "", estadoScanntech: "", emailsCopia: [], contatoEmail: "", contatoTelefone: "" },
  uy: { ativo: true, empresaScanntech: "", docScanntech: "", cidadeScanntech: "", estadoScanntech: "", emailsCopia: [], contatoEmail: "", contatoTelefone: "" },
  ar: { ativo: true, empresaScanntech: "", docScanntech: "", cidadeScanntech: "", estadoScanntech: "", emailsCopia: [], contatoEmail: "", contatoTelefone: "" },
  pe: { ativo: true, empresaScanntech: "", docScanntech: "", cidadeScanntech: "", estadoScanntech: "", emailsCopia: [], contatoEmail: "", contatoTelefone: "" },
  cl: { ativo: true, empresaScanntech: "", docScanntech: "", cidadeScanntech: "", estadoScanntech: "", emailsCopia: [], contatoEmail: "", contatoTelefone: "" },
};

export async function lerConfigPais(pais: CodigoPais): Promise<ConfigPais> {
  const l = await prisma.configuracao.findUnique({ where: { chave: `pais.${pais}` } });
  if (!l) return PADRAO_PAIS[pais];
  try {
    return { ...PADRAO_PAIS[pais], ...(JSON.parse(l.valor) as Partial<ConfigPais>) };
  } catch {
    return PADRAO_PAIS[pais];
  }
}

export async function gravarConfigPais(pais: CodigoPais, cfg: ConfigPais, autor: string) {
  const valor = JSON.stringify(cfg);
  await prisma.configuracao.upsert({
    where: { chave: `pais.${pais}` },
    create: { chave: `pais.${pais}`, valor, atualizadoPor: autor },
    update: { valor, atualizadoPor: autor },
  });
}
