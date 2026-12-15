import { agendarWebhooks } from "./webhooks";
import { urlApp, modoTeste } from "./ambiente";
import { z } from "zod";
import { Prisma, TermoStatus, TipoEmpresa, type Termo } from "@prisma/client";
import { prisma } from "./db";
import { obterPais, type CodigoPais, type Pais } from "./paises";
import { lerConfig, lerConfigPais } from "./config";
import { renderizarModelo, paraHtml, type DadosModelo } from "./modelo";
import { hmac, iguais, sha256, tokenAleatorio, codigoNumerico } from "./seguranca";
import { registrarEvento } from "./auditoria";
import { gerarPdfTermo, anexarRegistro, type LinhaRegistro } from "./pdf";
import { selarPdf, certificadoConfigurado } from "./selo";
import { enviarEmail, layoutEmail, escHtml } from "./email";
import type { Origem } from "./requisicao";

export class ErroUsuario extends Error {
  campos?: Record<string, string>;
  status: number;
  constructor(msg: string, campos?: Record<string, string>, status = 400) {
    super(msg);
    this.campos = campos;
    this.status = status;
  }
}

const VALIDADE_CODIGO_MIN = 10;
const MAX_TENTATIVAS_CODIGO = 5;
const MAX_ENVIOS_CODIGO = 5;
const ESPERA_REENVIO_S = 60;

// ---------- entrada ----------

const empresaEntrada = z.object({
  empresaId: z.string().uuid().optional(),
  nome: z.string().trim().max(200).optional(),
  doc: z.string().trim().max(40).optional(),
});

export const entradaTermo = z.object({
  razaoSocial: z.string().trim().min(2).max(200),
  docEmpresa: z.string().trim().min(3).max(40),
  cidade: z.string().trim().min(2).max(120),
  estado: z.string().trim().min(2).max(120),
  compartilharEstoque: z.boolean(),
  distribuidores: z.array(empresaEntrada).max(30),
  industrias: z.array(empresaEntrada).max(30),
  signatarioNome: z.string().trim().min(5).max(160),
  signatarioEmail: z.string().trim().toLowerCase().email().max(200),
  signatarioDoc: z.string().trim().min(3).max(40),
  signatarioCargo: z.string().trim().min(2).max(120),
  signatarioTelefone: z.string().trim().max(40).optional().or(z.literal("")),
  declaraPoderes: z.literal(true),
});
export type EntradaTermo = z.infer<typeof entradaTermo>;

export interface EmpresaEscolhida {
  empresaId: string | null;
  odooId: number | null;
  nome: string;
  doc: string | null;
  manual: boolean;
}

async function resolverEmpresas(pais: CodigoPais, tipo: TipoEmpresa, itens: EntradaTermo["industrias"]): Promise<EmpresaEscolhida[]> {
  const r: EmpresaEscolhida[] = [];
  for (const it of itens) {
    if (it.empresaId) {
      // Nome e documento vêm do cadastro, não do navegador.
      const e = await prisma.empresa.findFirst({ where: { id: it.empresaId, pais, tipo, ativo: true } });
      if (!e) throw new ErroUsuario("Uma das empresas escolhidas não está mais disponível. Escolha de novo.");
      r.push({ empresaId: e.id, odooId: e.odooId, nome: e.nome, doc: e.doc, manual: false });
    } else if (it.nome && it.nome.length >= 2) {
      r.push({ empresaId: null, odooId: null, nome: it.nome, doc: it.doc || null, manual: true });
    }
  }
  const vistos = new Set<string>();
  return r.filter((e) => {
    const k = e.empresaId ?? `m:${e.nome.toLowerCase()}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
}

function validarEntrada(pais: Pais, d: EntradaTermo) {
  const erros: Record<string, string> = {};
  if (!pais.docEmpresa.validar(d.docEmpresa)) erros.docEmpresa = `${pais.docEmpresa.rotulo} inválido`;
  if (!pais.docPessoa.validar(d.signatarioDoc)) erros.signatarioDoc = `${pais.docPessoa.rotulo} inválido`;
  if (pais.regiao.opcoes && !pais.regiao.opcoes.includes(d.estado)) erros.estado = "Estado inválido";
  if (Object.keys(erros).length) throw new ErroUsuario("Confira os campos destacados.", erros);
}

// ---------- formatação ----------

export function listaEmpresas(lista: EmpresaEscolhida[], idioma: "pt" | "es"): string {
  if (!lista.length) return idioma === "pt" ? "não" : "no";
  return lista.map((e) => (e.doc ? `${e.nome} ${e.doc}` : e.nome)).join("; ");
}

export function formatarDataHora(d: Date, pais: Pais): string {
  const loc = pais.idioma === "pt" ? "pt-BR" : "es";
  const data = new Intl.DateTimeFormat(loc, { day: "2-digit", month: "short", year: "numeric", timeZone: pais.fusoHorario }).format(d).replace(/\./g, "");
  const hora = new Intl.DateTimeFormat(loc, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: pais.fusoHorario }).format(d);
  return `${data}, ${hora}`;
}

function formatarData(d: Date, pais: Pais): string {
  return new Intl.DateTimeFormat(pais.idioma === "pt" ? "pt-BR" : "es", { day: "numeric", month: "long", year: "numeric", timeZone: pais.fusoHorario }).format(d);
}

async function modeloAtivo(pais: CodigoPais) {
  const m = await prisma.termoModelo.findFirst({ where: { pais, ativo: true }, orderBy: { versao: "desc" } });
  if (!m) throw new ErroUsuario("O termo deste país ainda não foi publicado. Fale com a Scanntech.", undefined, 503);
  return m;
}

function tituloArquivo(t: Pick<Termo, "razaoSocial" | "docEmpresa" | "numero">, idioma: "pt" | "es") {
  const base = idioma === "pt" ? "Termo de Autorização" : "Autorización";
  return `${base} ${t.razaoSocial} ${t.docEmpresa} nº ${t.numero}`;
}

export function nomeArquivo(t: Pick<Termo, "razaoSocial" | "docEmpresa" | "numero">, idioma: "pt" | "es") {
  return (
    tituloArquivo(t, idioma)
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\//g, "-")
      .replace(/[^\w\s.-]/g, "")
      .replace(/\s+/g, "_")
      .slice(0, 150) + ".pdf"
  );
}

// ---------- criação / atualização ----------

export async function salvarRascunho(
  paisCodigo: string,
  bruto: unknown,
  origem: Origem,
  existente?: { id: string; token: string },
) {
  const pais = obterPais(paisCodigo);
  if (!pais) throw new ErroUsuario("País inválido.", undefined, 404);
  const cfgPais = await lerConfigPais(pais.codigo);
  if (!cfgPais.ativo) throw new ErroUsuario("Formulário indisponível para este país no momento.", undefined, 503);

  const parse = entradaTermo.safeParse(bruto);
  if (!parse.success) {
    const campos: Record<string, string> = {};
    for (const i of parse.error.issues) campos[String(i.path[0])] = "Obrigatório ou inválido";
    throw new ErroUsuario("Confira os campos destacados.", campos);
  }
  const d = parse.data;
  validarEntrada(pais, d);
  const distribuidores = await resolverEmpresas(pais.codigo, TipoEmpresa.DISTRIBUIDOR, d.distribuidores);
  const industrias = await resolverEmpresas(pais.codigo, TipoEmpresa.INDUSTRIA, d.industrias);
  if (!distribuidores.length && !industrias.length)
    throw new ErroUsuario(pais.idioma === "pt" ? "Escolha pelo menos uma indústria ou um distribuidor." : "Elija al menos una industria o un distribuidor.", { empresas: "obrigatorio" });

  const modelo = await modeloAtivo(pais.codigo);
  const agora = new Date();
  const docEmpresa = pais.docEmpresa.formatar(d.docEmpresa);
  const signatarioDoc = pais.docPessoa.formatar(d.signatarioDoc);
  const dados: DadosModelo = {
    razao_social: d.razaoSocial,
    doc_empresa: docEmpresa,
    rotulo_doc_empresa: pais.codigo === "br" ? "CNPJ/MF" : pais.docEmpresa.rotulo,
    cidade: d.cidade,
    estado: d.estado,
    empresa_scanntech: cfgPais.empresaScanntech || "SCANNTECH",
    doc_scanntech: cfgPais.docScanntech,
    cidade_scanntech: cfgPais.cidadeScanntech,
    estado_scanntech: cfgPais.estadoScanntech,
    estoque_sim: d.compartilharEstoque ? "x" : " ",
    estoque_nao: d.compartilharEstoque ? " " : "x",
    distribuidores: listaEmpresas(distribuidores, pais.idioma),
    industrias: listaEmpresas(industrias, pais.idioma),
    signatario_nome: d.signatarioNome,
    signatario_doc: signatarioDoc,
    rotulo_doc_pessoa: pais.docPessoa.rotulo,
    signatario_cargo: d.signatarioCargo,
    signatario_email: d.signatarioEmail,
    data: formatarData(agora, pais),
  };
  const texto = renderizarModelo(modelo.corpo, dados);
  const campos = {
    razaoSocial: d.razaoSocial,
    docEmpresa,
    cidade: d.cidade,
    estado: d.estado,
    compartilharEstoque: d.compartilharEstoque,
    distribuidores: distribuidores as unknown as Prisma.InputJsonValue,
    industrias: industrias as unknown as Prisma.InputJsonValue,
    signatarioNome: d.signatarioNome,
    signatarioEmail: d.signatarioEmail,
    signatarioDoc,
    signatarioCargo: d.signatarioCargo,
    signatarioTelefone: d.signatarioTelefone || null,
    modeloId: modelo.id,
    textoRenderizado: texto,
    textoHash: sha256(texto),
  };
  const resumoLog = {
    pais: pais.codigo,
    modelo: `${modelo.pais} v${modelo.versao}`,
    textoHash: campos.textoHash,
    campos: { ...campos, textoRenderizado: undefined, modeloId: undefined },
  };

  if (existente) {
    const atual = await termoComToken(existente.id, existente.token);
    if (atual.pais !== pais.codigo) throw new ErroUsuario("País não confere.", undefined, 400);
    if (atual.status !== TermoStatus.RASCUNHO && atual.status !== TermoStatus.AGUARDANDO_CODIGO)
      throw new ErroUsuario("Este termo já foi assinado ou encerrado.", undefined, 409);
    const t = await prisma.$transaction(async (tx) => {
      const t = await tx.termo.update({ where: { id: atual.id }, data: { ...campos, status: TermoStatus.RASCUNHO, aceiteEm: null } });
      await tx.codigoVerificacao.updateMany({ where: { termoId: atual.id, usadoEm: null }, data: { expiraEm: agora } });
      await registrarEvento({ termoId: t.id, tipo: "termo.dados_alterados", ator: d.signatarioEmail, dados: resumoLog, ...origem }, tx);
      return t;
    });
    return { id: t.id, token: existente.token, numero: t.numero, html: paraHtml(texto), textoHash: campos.textoHash, email: t.signatarioEmail };
  }

  const token = tokenAleatorio();
  const dias = Number(await lerConfig("validadeDias")) || 30;
  const t = await prisma.$transaction(async (tx) => {
    const t = await tx.termo.create({
      data: { ...campos, pais: pais.codigo, tokenHash: hmac(token), expiraEm: new Date(agora.getTime() + dias * 86_400_000) },
    });
    await registrarEvento({ termoId: t.id, tipo: "termo.criado", ator: d.signatarioEmail, dados: resumoLog, ...origem }, tx);
    return t;
  });
  return { id: t.id, token, numero: t.numero, html: paraHtml(texto), textoHash: campos.textoHash, email: t.signatarioEmail };
}

export async function termoComToken(id: string, token: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id) || !token) throw new ErroUsuario("Link inválido.", undefined, 404);
  const t = await prisma.termo.findUnique({ where: { id } });
  if (!t || !iguais(t.tokenHash, hmac(token))) throw new ErroUsuario("Link inválido.", undefined, 404);
  if (t.status !== TermoStatus.ASSINADO && t.expiraEm < new Date()) {
    if (t.status !== TermoStatus.EXPIRADO) await prisma.termo.update({ where: { id }, data: { status: TermoStatus.EXPIRADO } });
    throw new ErroUsuario("O prazo para assinar este termo terminou. Preencha de novo.", undefined, 410);
  }
  return t;
}

// ---------- código de verificação ----------

export async function enviarCodigo(id: string, token: string, origem: Origem) {
  const t = await termoComToken(id, token);
  if (t.status === TermoStatus.ASSINADO || t.status === TermoStatus.REVOGADO) throw new ErroUsuario("Este termo já foi assinado.", undefined, 409);
  const pais = obterPais(t.pais)!;
  const ultimos = await prisma.codigoVerificacao.findMany({ where: { termoId: id }, orderBy: { criadoEm: "desc" } });
  if (ultimos.length >= MAX_ENVIOS_CODIGO) throw new ErroUsuario("Limite de envios atingido. Preencha o termo de novo.", undefined, 429);
  if (ultimos[0] && Date.now() - ultimos[0].criadoEm.getTime() < ESPERA_REENVIO_S * 1000)
    throw new ErroUsuario("Aguarde um minuto para pedir outro código.", undefined, 429);

  const codigo = codigoNumerico();
  await prisma.$transaction(async (tx) => {
    await tx.codigoVerificacao.updateMany({ where: { termoId: id, usadoEm: null }, data: { expiraEm: new Date() } });
    await tx.codigoVerificacao.create({
      data: { termoId: id, codigoHash: hmac(`${id}:${codigo}`), destino: t.signatarioEmail, expiraEm: new Date(Date.now() + VALIDADE_CODIGO_MIN * 60_000) },
    });
    await tx.termo.update({ where: { id }, data: { status: TermoStatus.AGUARDANDO_CODIGO } });
  });

  const pt = pais.idioma === "pt";
  let envio: Awaited<ReturnType<typeof enviarEmail>>;
  try {
    envio = await enviarEmail({
      para: t.signatarioEmail,
      assunto: pt ? `Seu código para assinar o termo: ${codigo}` : `Su código para firmar el documento: ${codigo}`,
      texto: pt
        ? `Olá, ${t.signatarioNome}.\n\nSeu código para assinar o Termo de Autorização de ${t.razaoSocial} é ${codigo}. Ele vale por ${VALIDADE_CODIGO_MIN} minutos.\n\nSe você não pediu este código, ignore esta mensagem.`
        : `Hola, ${t.signatarioNome}.\n\nSu código para firmar la Autorización de ${t.razaoSocial} es ${codigo}. Es válido por ${VALIDADE_CODIGO_MIN} minutos.\n\nSi usted no lo solicitó, ignore este mensaje.`,
      html: layoutEmail(
        pt ? "Código para assinar o termo" : "Código para firmar el documento",
        `<p>${pt ? "Olá" : "Hola"}, ${escHtml(t.signatarioNome)}.</p>
         <p>${pt ? "Seu código para assinar o Termo de Autorização de" : "Su código para firmar la Autorización de"} <strong>${escHtml(t.razaoSocial)}</strong>:</p>
         <p style="font-size:32px;font-weight:bold;letter-spacing:8px;color:#054fe1;margin:16px 0">${codigo}</p>
         <p>${pt ? `Ele vale por ${VALIDADE_CODIGO_MIN} minutos. Se você não pediu este código, ignore esta mensagem.` : `Es válido por ${VALIDADE_CODIGO_MIN} minutos. Si usted no lo solicitó, ignore este mensaje.`}</p>`,
      ),
    });
  } catch (e) {
    await registrarEvento({ termoId: id, tipo: "codigo.falha_envio", ator: "sistema", dados: { destino: t.signatarioEmail, erro: (e as Error).message }, ...origem });
    throw new ErroUsuario(pt ? "Não foi possível enviar o e-mail. Confira o endereço e tente de novo." : "No fue posible enviar el correo. Verifique la dirección e intente de nuevo.", undefined, 502);
  }
  await registrarEvento({ termoId: id, tipo: "codigo.enviado", ator: "sistema", dados: { destino: t.signatarioEmail }, ...origem });
  // Modo teste sem SMTP: devolve o código para aparecer na tela (o e-mail não sai de verdade).
  const codigoTeste = modoTeste() && envio.modo === "arquivo" ? codigo : undefined;
  return { email: t.signatarioEmail, reenviarEmSegundos: ESPERA_REENVIO_S, codigoTeste };
}

// ---------- assinatura ----------

const entradaAssinatura = z.object({
  codigo: z.string().trim().regex(/^\d{6}$/),
  aceiteTermo: z.literal(true),
  aceitePrivacidade: z.literal(true),
  textoHash: z.string().length(64),
  geo: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), precisao: z.number().min(0).max(1e6).optional() })
    .nullable()
    .optional(),
});

function descreverEvento(tipo: string, dados: Record<string, unknown>, ip: string | null, t: Termo, pais: Pais): string | null {
  const pt = pais.idioma === "pt";
  const ipTxt = ip ? ` IP: ${ip}.` : "";
  switch (tipo) {
    case "termo.criado":
      return pt
        ? `${t.signatarioNome} (${t.signatarioEmail}) preencheu o formulário público e criou este documento.${ipTxt} Data limite para assinatura: ${formatarDataHora(t.expiraEm, pais)}. Idioma: português.`
        : `${t.signatarioNome} (${t.signatarioEmail}) completó el formulario público y creó este documento.${ipTxt} Fecha límite para firmar: ${formatarDataHora(t.expiraEm, pais)}. Idioma: español.`;
    case "termo.dados_alterados":
      return pt ? `Os dados do formulário foram alterados antes da assinatura.${ipTxt}` : `Los datos del formulario fueron modificados antes de la firma.${ipTxt}`;
    case "codigo.enviado":
      return pt ? `Código de verificação enviado para ${String(dados.destino)}.` : `Código de verificación enviado a ${String(dados.destino)}.`;
    case "codigo.invalido":
      return pt ? `Código de verificação incorreto informado.${ipTxt}` : `Se informó un código de verificación incorrecto.${ipTxt}`;
    case "codigo.validado":
      return pt ? `Código de verificação confirmado (token via e-mail ${t.signatarioEmail}).${ipTxt}` : `Código de verificación confirmado (token vía correo ${t.signatarioEmail}).${ipTxt}`;
    case "termo.aceite":
      return pt
        ? `${t.signatarioNome} declarou ter lido e aceito integralmente o termo e o uso dos dados pessoais para esta assinatura. Hash do texto aceito: ${String(dados.textoHash)}.`
        : `${t.signatarioNome} declaró haber leído y aceptado íntegramente el documento y el uso de sus datos personales para esta firma. Hash del texto aceptado: ${String(dados.textoHash)}.`;
    default:
      return null;
  }
}

export async function assinar(id: string, token: string, bruto: unknown, origem: Origem) {
  const t = await termoComToken(id, token);
  const pais = obterPais(t.pais)!;
  const pt = pais.idioma === "pt";
  if (t.status === TermoStatus.ASSINADO) throw new ErroUsuario(pt ? "Este termo já foi assinado." : "Este documento ya fue firmado.", undefined, 409);
  if (t.status !== TermoStatus.AGUARDANDO_CODIGO) throw new ErroUsuario(pt ? "Peça o código de verificação primeiro." : "Solicite primero el código de verificación.", undefined, 409);

  const p = entradaAssinatura.safeParse(bruto);
  if (!p.success) throw new ErroUsuario(pt ? "Marque as caixas de aceite e informe o código de 6 dígitos." : "Marque las casillas de aceptación e informe el código de 6 dígitos.");
  const e = p.data;
  if (e.textoHash !== t.textoHash) throw new ErroUsuario(pt ? "O texto do termo mudou. Revise de novo antes de assinar." : "El texto cambió. Revíselo de nuevo antes de firmar.", undefined, 409);

  // 1) confere o código
  const cod = await prisma.codigoVerificacao.findFirst({ where: { termoId: id, usadoEm: null }, orderBy: { criadoEm: "desc" } });
  if (!cod || cod.expiraEm < new Date()) throw new ErroUsuario(pt ? "Código expirado. Peça um novo." : "Código vencido. Solicite uno nuevo.", { codigo: "expirado" });
  if (cod.tentativas >= MAX_TENTATIVAS_CODIGO) throw new ErroUsuario(pt ? "Muitas tentativas. Peça um novo código." : "Demasiados intentos. Solicite un nuevo código.", { codigo: "bloqueado" }, 429);
  if (!iguais(cod.codigoHash, hmac(`${id}:${e.codigo}`))) {
    await prisma.codigoVerificacao.update({ where: { id: cod.id }, data: { tentativas: { increment: 1 } } });
    await registrarEvento({ termoId: id, tipo: "codigo.invalido", ator: t.signatarioEmail, dados: { tentativa: cod.tentativas + 1 }, ...origem });
    throw new ErroUsuario(pt ? "Código incorreto." : "Código incorrecto.", { codigo: "incorreto" });
  }
  const marcado = await prisma.codigoVerificacao.updateMany({ where: { id: cod.id, usadoEm: null }, data: { usadoEm: new Date() } });
  if (!marcado.count) throw new ErroUsuario(pt ? "Código já utilizado." : "Código ya utilizado.", undefined, 409);

  const agora = new Date();
  await registrarEvento({ termoId: id, tipo: "codigo.validado", ator: t.signatarioEmail, dados: { destino: cod.destino }, ...origem });
  await registrarEvento({ termoId: id, tipo: "termo.aceite", ator: t.signatarioEmail, dados: { textoHash: t.textoHash, aceiteTermo: true, aceitePrivacidade: true }, ...origem });

  // 2) PDF original (só o termo) e o hash dele
  const modelo = await prisma.termoModelo.findUniqueOrThrow({ where: { id: t.modeloId } });
  const original = await gerarPdfTermo({
    titulo: tituloArquivo(t, pais.idioma),
    texto: t.textoRenderizado,
    rodape: `${pt ? "Documento" : "Documento"} nº ${t.numero} · ID ${t.id} · ${pt ? "modelo" : "modelo"} ${modelo.pais.toUpperCase()} v${modelo.versao}`,
    data: agora,
  });
  const hashOriginal = sha256(original);

  // 3) registro (log) anexado ao PDF
  const eventos = await prisma.eventoAuditoria.findMany({ where: { termoId: id }, orderBy: { id: "asc" } });
  const linhas: LinhaRegistro[] = [];
  for (const ev of eventos) {
    const desc = descreverEvento(ev.tipo, ev.dados as Record<string, unknown>, ev.ip, t, pais);
    if (desc) linhas.push({ quando: formatarDataHora(ev.criadoEm, pais), descricao: desc });
  }
  const geoTxt = e.geo ? (pt ? ` Localização compartilhada pelo dispositivo: latitude ${e.geo.lat} e longitude ${e.geo.lng}.` : ` Ubicación compartida por el dispositivo: latitud ${e.geo.lat} y longitud ${e.geo.lng}.`) : "";
  linhas.push({
    quando: formatarDataHora(agora, pais),
    descricao: pt
      ? `${t.signatarioNome} assinou como parte. Pontos de autenticação: token via e-mail ${t.signatarioEmail}. ${pais.docPessoa.rotulo} informado: ${t.signatarioDoc}. IP: ${origem.ip ?? "não identificado"}. Navegador: ${origem.userAgent ?? "não identificado"}.${geoTxt}`
      : `${t.signatarioNome} firmó como parte. Puntos de autenticación: token vía correo ${t.signatarioEmail}. ${pais.docPessoa.rotulo} informado: ${t.signatarioDoc}. IP: ${origem.ip ?? "no identificada"}. Navegador: ${origem.userAgent ?? "no identificado"}.${geoTxt}`,
  });
  linhas.push({
    quando: formatarDataHora(agora, pais),
    descricao: pt
      ? `Processo de assinatura finalizado. Documento nº ${t.numero} concluído.`
      : `Proceso de firma finalizado. Documento n.º ${t.numero} concluido.`,
  });

  const appUrl = urlApp();
  const comRegistro = await anexarRegistro(
    original,
    {
      idioma: pais.idioma,
      tituloDocumento: tituloArquivo(t, pais.idioma),
      id: t.id,
      numero: t.numero,
      hashOriginal,
      signatario: {
        nome: t.signatarioNome,
        rotuloDoc: pais.docPessoa.rotulo,
        doc: t.signatarioDoc,
        email: t.signatarioEmail,
        cargo: t.signatarioCargo,
        quando: formatarDataHora(agora, pais),
      },
      eventos: linhas,
      baseLegal: pais.baseLegal,
      urlValidacao: `${appUrl}/validar`,
      fuso: pais.fusoHorario,
      selado: await certificadoConfigurado(),
    },
    agora,
  );

  // 4) selo digital com o certificado da Scanntech (se configurado)
  const { pdf: final, selado } = await selarPdf(comRegistro, {
    motivo: pt ? `Termo de Autorização nº ${t.numero} assinado eletronicamente` : `Autorización n.º ${t.numero} firmada electrónicamente`,
    local: pais.nome,
    data: agora,
  });
  const hashFinal = sha256(final);

  // 5) grava, só se ninguém assinou no meio do caminho
  const atualizado = await prisma.$transaction(async (tx) => {
    const r = await tx.termo.updateMany({
      where: { id, status: TermoStatus.AGUARDANDO_CODIGO },
      data: {
        status: TermoStatus.ASSINADO,
        aceiteEm: agora,
        assinadoEm: agora,
        assinaturaIp: origem.ip,
        assinaturaUserAgent: origem.userAgent,
        assinaturaGeo: e.geo ? (e.geo as Prisma.InputJsonValue) : Prisma.JsonNull,
        hashOriginal,
        hashFinal,
        pdfFinal: Buffer.from(final),
        seladoComCertificado: selado,
      },
    });
    if (!r.count) return false;
    await registrarEvento(
      { termoId: id, tipo: "termo.assinado", ator: t.signatarioEmail, dados: { hashOriginal, hashFinal, selado, geo: e.geo ?? null }, ...origem },
      tx,
    );
    return true;
  });
  if (!atualizado) throw new ErroUsuario(pt ? "Este termo já foi assinado." : "Este documento ya fue firmado.", undefined, 409);

  // 6) e-mail final com o PDF para o varejo e para a Scanntech
  await enviarPdfAssinado(id, "sistema");
  agendarWebhooks("termo.assinado", id);

  return { numero: t.numero, hashFinal, email: t.signatarioEmail };
}

export async function enviarPdfAssinado(id: string, ator: string, apenasPara?: string[]) {
  const t = await prisma.termo.findUniqueOrThrow({ where: { id } });
  if (t.status !== TermoStatus.ASSINADO || !t.pdfFinal) throw new ErroUsuario("Termo não assinado.");
  const pais = obterPais(t.pais)!;
  const pt = pais.idioma === "pt";
  const cfg = await lerConfigPais(pais.codigo);
  const destinatarios = apenasPara ?? [t.signatarioEmail, ...cfg.emailsCopia];
  const appUrl = urlApp();
  const lista = (v: unknown) => listaEmpresas(v as EmpresaEscolhida[], pais.idioma);
  try {
    const r = await enviarEmail({
      para: [...new Set(destinatarios.map((x) => x.trim().toLowerCase()).filter(Boolean))],
      assunto: pt ? `Termo de Autorização assinado · ${t.razaoSocial} · nº ${t.numero}` : `Autorización firmada · ${t.razaoSocial} · n.º ${t.numero}`,
      texto: pt
        ? `O Termo de Autorização nº ${t.numero} de ${t.razaoSocial} (${t.docEmpresa}) foi assinado por ${t.signatarioNome}.\nO PDF assinado está anexo.\nCódigo de verificação (SHA-256): ${t.hashFinal}\nConfira a autenticidade em ${appUrl}/validar`
        : `La Autorización n.º ${t.numero} de ${t.razaoSocial} (${t.docEmpresa}) fue firmada por ${t.signatarioNome}.\nEl PDF firmado está adjunto.\nCódigo de verificación (SHA-256): ${t.hashFinal}\nVerifique la autenticidad en ${appUrl}/validar`,
      html: layoutEmail(
        pt ? "Termo de Autorização assinado" : "Autorización firmada",
        `<p>${pt ? "O termo abaixo foi assinado eletronicamente. O PDF assinado, com o registro da assinatura, está anexo." : "El documento fue firmado electrónicamente. El PDF firmado, con el registro de la firma, está adjunto."}</p>
         <table style="width:100%;border-collapse:collapse;font-size:14px">
           <tr><td style="padding:6px 0;color:#8a8a8a">${pt ? "Documento" : "Documento"}</td><td style="padding:6px 0"><strong>nº ${t.numero}</strong></td></tr>
           <tr><td style="padding:6px 0;color:#8a8a8a">${pt ? "Varejo" : "Comercio"}</td><td style="padding:6px 0">${escHtml(t.razaoSocial)} · ${escHtml(t.docEmpresa)}</td></tr>
           <tr><td style="padding:6px 0;color:#8a8a8a">${pt ? "Assinado por" : "Firmado por"}</td><td style="padding:6px 0">${escHtml(t.signatarioNome)} · ${escHtml(t.signatarioCargo)}</td></tr>
           <tr><td style="padding:6px 0;color:#8a8a8a">${pt ? "Estoque" : "Inventario"}</td><td style="padding:6px 0">${t.compartilharEstoque ? (pt ? "Sim" : "Sí") : pt ? "Não" : "No"}</td></tr>
           <tr><td style="padding:6px 0;color:#8a8a8a">${pt ? "Distribuidores" : "Distribuidores"}</td><td style="padding:6px 0">${escHtml(lista(t.distribuidores))}</td></tr>
           <tr><td style="padding:6px 0;color:#8a8a8a">${pt ? "Indústrias" : "Industrias"}</td><td style="padding:6px 0">${escHtml(lista(t.industrias))}</td></tr>
         </table>
         <p style="font-size:12px;color:#8a8a8a;word-break:break-all">${pt ? "Código de verificação" : "Código de verificación"} (SHA-256): ${t.hashFinal}</p>
         <p><a href="${appUrl}/validar" style="display:inline-block;background:#054fe1;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">${pt ? "Conferir autenticidade" : "Verificar autenticidad"}</a></p>`,
      ),
      anexos: [{ nome: nomeArquivo(t, pais.idioma), conteudo: t.pdfFinal, tipo: "application/pdf" }],
    });
    await registrarEvento({ termoId: id, tipo: "email.pdf_enviado", ator, dados: { para: destinatarios, modo: r.modo, id: r.id } });
    return { ok: true };
  } catch (err) {
    await registrarEvento({ termoId: id, tipo: "email.falha", ator, dados: { para: destinatarios, erro: (err as Error).message } });
    return { ok: false, erro: (err as Error).message };
  }
}

// ---------- validação pública ----------

export async function validarPorHash(hash: string) {
  const h = hash.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(h)) return null;
  const t = await prisma.termo.findUnique({ where: { hashFinal: h } });
  if (!t || (t.status !== TermoStatus.ASSINADO && t.status !== TermoStatus.REVOGADO)) return null;
  const pais = obterPais(t.pais)!;
  return {
    numero: t.numero,
    pais: pais.nome,
    razaoSocial: t.razaoSocial,
    docEmpresa: t.docEmpresa,
    signatario: t.signatarioNome,
    assinadoEm: t.assinadoEm ? formatarDataHora(t.assinadoEm, pais) : null,
    hashOriginal: t.hashOriginal,
    hashFinal: t.hashFinal,
    selado: t.seladoComCertificado,
    revogado: t.status === TermoStatus.REVOGADO,
  };
}
