"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Papel, TermoStatus, TipoEmpresa } from "@prisma/client";
import { prisma } from "@/lib/db";
import { exigirUsuarioApi } from "@/lib/acesso";
import { registrarEvento, verificarCadeia } from "@/lib/auditoria";
import { CHAVES, gravarConfig, gravarConfigPais, lerConfigPais, type ChaveConfig } from "@/lib/config";
import { sincronizarOdoo, testarOdoo, normalizarDoc } from "@/lib/odoo";
import { testarEmail } from "@/lib/email";
import { testarCertificado } from "@/lib/selo";
import { enviarPdfAssinado } from "@/lib/termos";
import { camposDesconhecidos } from "@/lib/modelo";
import { obterPais } from "@/lib/paises";
import { AuthError } from "next-auth";
import { signIn, signOut } from "@/auth";
import { origemDaRequisicao } from "@/lib/requisicao";

export interface Retorno {
  ok: boolean;
  mensagem: string;
}

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

async function log(tipo: string, ator: string, dados: Record<string, unknown>, termoId?: string) {
  const o = await origemDaRequisicao();
  await registrarEvento({ termoId: termoId ?? null, tipo, ator, dados, ...o });
}

// ---------- login ----------

export async function entrar(provedor: string, form: FormData) {
  try {
    await signIn(provedor, { redirectTo: "/admin", ...(provedor === "teste" ? { email: s(form, "email") } : {}) });
  } catch (e) {
    if (e instanceof AuthError) redirect("/admin/entrar?error=AccessDenied");
    throw e; // o redirecionamento de sucesso do Next também chega aqui como exceção
  }
}

export async function sair() {
  await signOut({ redirectTo: "/admin/entrar" });
}

// ---------- termos ----------

export async function reenviarPdf(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi();
  const id = s(f, "id");
  const para = s(f, "para");
  const lista = para ? para.split(/[,;\s]+/).filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) : undefined;
  if (para && !lista?.length) return { ok: false, mensagem: "Informe e-mails válidos." };
  const r = await enviarPdfAssinado(id, u.email, lista);
  revalidatePath(`/admin/termos/${id}`);
  return r.ok ? { ok: true, mensagem: "PDF enviado." } : { ok: false, mensagem: `Falha no envio: ${r.erro}` };
}

export async function revogarTermo(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const id = s(f, "id");
  const motivo = s(f, "motivo");
  if (motivo.length < 5) return { ok: false, mensagem: "Explique o motivo da revogação." };
  const r = await prisma.termo.updateMany({
    where: { id, status: TermoStatus.ASSINADO },
    data: { status: TermoStatus.REVOGADO, revogadoEm: new Date(), revogadoPor: u.email, motivoRevogacao: motivo },
  });
  if (!r.count) return { ok: false, mensagem: "Só termos assinados podem ser revogados." };
  await log("termo.revogado", u.email, { motivo }, id);
  revalidatePath(`/admin/termos/${id}`);
  return { ok: true, mensagem: "Termo revogado." };
}

// ---------- auditoria ----------

export async function verificarLog(): Promise<Retorno> {
  const u = await exigirUsuarioApi();
  const r = await verificarCadeia();
  await log("auditoria.verificada", u.email, { ok: r.ok, total: r.total, erro: r.primeiroErro ?? null });
  return r.ok
    ? { ok: true, mensagem: `Cadeia íntegra: ${r.total} eventos conferidos, nenhum alterado ou removido.` }
    : { ok: false, mensagem: `Cadeia QUEBRADA no evento ${r.primeiroErro?.id}: ${r.primeiroErro?.motivo}` };
}

// ---------- configurações ----------

export async function salvarConfiguracoes(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const alteradas: string[] = [];
  for (const chave of Object.keys(CHAVES) as ChaveConfig[]) {
    if (chave === "certificadoP12" || chave === "certificadoSenha") continue; // tela própria
    if (!f.has(chave)) continue;
    const valor = s(f, chave);
    if (CHAVES[chave].secreto && valor === "") continue; // vazio = manter o atual
    if ((chave === "odooDominioIndustria" || chave === "odooDominioDistribuidor") && valor) {
      try {
        if (!Array.isArray(JSON.parse(valor.replaceAll("{pais}", "BR")))) throw new Error();
      } catch {
        return { ok: false, mensagem: `O filtro ${chave === "odooDominioIndustria" ? "de indústrias" : "de distribuidores"} precisa ser uma lista JSON.` };
      }
    }
    await gravarConfig(chave, valor, u.email);
    alteradas.push(chave);
  }
  for (const chave of ["odooChave", "smtpSenha"] as ChaveConfig[]) {
    if (f.get(`${chave}__apagar`) === "on") {
      await gravarConfig(chave, "", u.email);
      alteradas.push(`${chave} (apagada)`);
    }
  }
  // nunca registra valores, só quais chaves mudaram
  await log("config.alterada", u.email, { chaves: alteradas });
  revalidatePath("/admin/configuracoes");
  return { ok: true, mensagem: alteradas.length ? "Configurações salvas." : "Nada para salvar." };
}

export async function acaoTestarOdoo(): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const r = await testarOdoo();
  await log("odoo.testado", u.email, { ok: r.ok, mensagem: r.mensagem });
  return { ok: r.ok, mensagem: r.mensagem };
}

export async function acaoSincronizarOdoo(): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  try {
    const r = await sincronizarOdoo();
    await log("odoo.sincronizado", u.email, r);
    revalidatePath("/admin/empresas");
    return { ok: true, mensagem: `${r.total} empresas atualizadas (${Object.entries(r.porPais).map(([p, n]) => `${p.toUpperCase()}: ${n}`).join(", ") || "nenhuma"}). ${r.desativados} desativadas.` };
  } catch (e) {
    await log("odoo.falha", u.email, { erro: (e as Error).message });
    return { ok: false, mensagem: (e as Error).message };
  }
}

export async function acaoTestarEmail(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const para = s(f, "para") || u.email;
  try {
    const r = await testarEmail(para);
    await log("email.testado", u.email, { para, modo: r.modo });
    return { ok: true, mensagem: r.modo === "smtp" ? `E-mail de teste enviado para ${para}.` : `SMTP não configurado: o e-mail foi gravado em arquivo (${r.id}).` };
  } catch (e) {
    return { ok: false, mensagem: `Falha: ${(e as Error).message}` };
  }
}

export async function salvarCertificado(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  if (f.get("remover") === "on") {
    await gravarConfig("certificadoP12", "", u.email);
    await gravarConfig("certificadoSenha", "", u.email);
    await gravarConfig("certificadoNome", "", u.email);
    await log("certificado.removido", u.email, {});
    revalidatePath("/admin/configuracoes");
    return { ok: true, mensagem: "Certificado removido. Os próximos PDFs não serão selados." };
  }
  const arq = f.get("arquivo");
  const senha = String(f.get("senha") ?? "");
  if (!(arq instanceof File) || arq.size === 0) return { ok: false, mensagem: "Escolha o arquivo .pfx ou .p12." };
  if (arq.size > 100_000) return { ok: false, mensagem: "Arquivo grande demais para um certificado." };
  const b64 = Buffer.from(await arq.arrayBuffer()).toString("base64");
  const teste = await testarCertificado(b64, senha);
  if (!teste.ok) return teste;
  await gravarConfig("certificadoP12", b64, u.email);
  await gravarConfig("certificadoSenha", senha, u.email);
  await gravarConfig("certificadoNome", teste.mensagem.split(" · ")[0], u.email);
  await log("certificado.alterado", u.email, { certificado: teste.mensagem });
  revalidatePath("/admin/configuracoes");
  return { ok: true, mensagem: `Certificado salvo: ${teste.mensagem}` };
}

export async function salvarPais(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const pais = obterPais(s(f, "pais"));
  if (!pais) return { ok: false, mensagem: "País inválido." };
  const atual = await lerConfigPais(pais.codigo);
  const emails = s(f, "emailsCopia")
    .split(/[,;\s]+/)
    .map((e) => e.toLowerCase())
    .filter(Boolean);
  const invalido = emails.find((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e));
  if (invalido) return { ok: false, mensagem: `E-mail inválido: ${invalido}` };
  const novo = {
    ...atual,
    ativo: f.get("ativo") === "on",
    empresaScanntech: s(f, "empresaScanntech"),
    docScanntech: s(f, "docScanntech"),
    cidadeScanntech: s(f, "cidadeScanntech"),
    estadoScanntech: s(f, "estadoScanntech"),
    emailsCopia: emails,
    contatoEmail: s(f, "contatoEmail"),
    contatoTelefone: s(f, "contatoTelefone"),
  };
  await gravarConfigPais(pais.codigo, novo, u.email);
  await log("pais.alterado", u.email, { pais: pais.codigo, antes: atual, depois: novo });
  revalidatePath("/admin/configuracoes");
  return { ok: true, mensagem: `${pais.nome} salvo.` };
}

// ---------- modelos de termo ----------

export async function salvarModelo(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const pais = obterPais(s(f, "pais"));
  if (!pais) return { ok: false, mensagem: "País inválido." };
  const corpo = String(f.get("corpo") ?? "").replace(/\r\n/g, "\n").trim();
  const titulo = s(f, "titulo") || "Termo";
  if (corpo.length < 200) return { ok: false, mensagem: "O texto está curto demais." };
  const desconhecidos = camposDesconhecidos(corpo);
  if (desconhecidos.length) return { ok: false, mensagem: `Campos desconhecidos no texto: ${desconhecidos.map((c) => `{{${c}}}`).join(", ")}` };
  const ativar = f.get("ativar") === "on";
  const novo = await prisma.$transaction(async (tx) => {
    const ultimo = await tx.termoModelo.findFirst({ where: { pais: pais.codigo }, orderBy: { versao: "desc" } });
    if (ativar) await tx.termoModelo.updateMany({ where: { pais: pais.codigo }, data: { ativo: false } });
    return tx.termoModelo.create({ data: { pais: pais.codigo, versao: (ultimo?.versao ?? 0) + 1, titulo, corpo, ativo: ativar, criadoPor: u.email } });
  });
  await log("modelo.criado", u.email, { pais: pais.codigo, versao: novo.versao, ativo: ativar, titulo });
  revalidatePath("/admin/modelos");
  return { ok: true, mensagem: `Versão ${novo.versao} criada${ativar ? " e publicada" : " (rascunho)"}.` };
}

export async function ativarModelo(f: FormData) {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const id = s(f, "id");
  const m = await prisma.termoModelo.findUniqueOrThrow({ where: { id } });
  await prisma.$transaction([
    prisma.termoModelo.updateMany({ where: { pais: m.pais }, data: { ativo: false } }),
    prisma.termoModelo.update({ where: { id }, data: { ativo: true } }),
  ]);
  await log("modelo.publicado", u.email, { pais: m.pais, versao: m.versao });
  revalidatePath("/admin/modelos");
}

// ---------- empresas ----------

export async function adicionarEmpresa(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const pais = obterPais(s(f, "pais"));
  const tipo = s(f, "tipo") === "DISTRIBUIDOR" ? TipoEmpresa.DISTRIBUIDOR : TipoEmpresa.INDUSTRIA;
  const nome = s(f, "nome");
  const doc = s(f, "doc") || null;
  if (!pais || nome.length < 2) return { ok: false, mensagem: "Informe país e nome." };
  const e = await prisma.empresa.create({ data: { pais: pais.codigo, tipo, nome, doc, docBusca: normalizarDoc(doc), origem: "manual" } });
  await log("empresa.criada", u.email, { id: e.id, pais: pais.codigo, tipo, nome, doc });
  revalidatePath("/admin/empresas");
  return { ok: true, mensagem: `${nome} adicionada.` };
}

export async function alternarEmpresa(f: FormData) {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const id = s(f, "id");
  const e = await prisma.empresa.findUniqueOrThrow({ where: { id } });
  await prisma.empresa.update({ where: { id }, data: { ativo: !e.ativo } });
  await log("empresa.alterada", u.email, { id, nome: e.nome, ativo: !e.ativo });
  revalidatePath("/admin/empresas");
}

// ---------- usuários ----------

export async function salvarUsuario(_: Retorno | null, f: FormData): Promise<Retorno> {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const email = s(f, "email").toLowerCase();
  const papel = s(f, "papel") === "ADMIN" ? Papel.ADMIN : Papel.LEITOR;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, mensagem: "E-mail inválido." };
  await prisma.usuario.upsert({ where: { email }, create: { email, papel, criadoPor: u.email }, update: { papel } });
  await log("usuario.salvo", u.email, { email, papel });
  revalidatePath("/admin/usuarios");
  return { ok: true, mensagem: `${email} agora é ${papel === Papel.ADMIN ? "admin" : "leitor"}.` };
}

export async function removerUsuario(f: FormData) {
  const u = await exigirUsuarioApi(Papel.ADMIN);
  const email = s(f, "email").toLowerCase();
  if (email === u.email) return;
  await prisma.usuario.delete({ where: { email } }).catch(() => null);
  await log("usuario.removido", u.email, { email });
  revalidatePath("/admin/usuarios");
}

export async function irParaTermo(f: FormData) {
  await exigirUsuarioApi();
  const n = Number(s(f, "numero"));
  const t = Number.isInteger(n) ? await prisma.termo.findUnique({ where: { numero: n }, select: { id: true } }) : null;
  redirect(t ? `/admin/termos/${t.id}` : "/admin?erro=nao-encontrado");
}
