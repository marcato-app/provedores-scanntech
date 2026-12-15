/** Nomes legíveis dos eventos do log, com ícone e tom para a linha do tempo. */
type Tom = "azul" | "verde" | "amarelo" | "vermelho" | "cinza";
const E: Record<string, [string, string, Tom]> = {
  "termo.criado": ["Termo preenchido", "termos", "azul"],
  "termo.dados_alterados": ["Dados do termo alterados", "editar", "azul"],
  "codigo.enviado": ["Código enviado por e-mail", "email", "azul"],
  "codigo.falha_envio": ["Falha ao enviar o código", "aviso", "vermelho"],
  "codigo.invalido": ["Código digitado errado", "aviso", "amarelo"],
  "codigo.validado": ["Código confirmado", "ok", "verde"],
  "termo.aceite": ["Termo aceito", "ok", "verde"],
  "termo.assinado": ["Termo assinado", "ok", "verde"],
  "termo.revogado": ["Termo revogado", "proibido", "vermelho"],
  "email.pdf_enviado": ["PDF enviado por e-mail", "email", "verde"],
  "email.falha": ["Falha no envio do e-mail", "aviso", "vermelho"],
  "email.testado": ["Teste de e-mail", "email", "cinza"],
  "pdf.baixado": ["PDF baixado", "baixar", "cinza"],
  "admin.consultou": ["Consultado no painel", "busca", "cinza"],
  "admin.exportou": ["Exportação CSV", "baixar", "cinza"],
  "auditoria.verificada": ["Integridade do log verificada", "log", "cinza"],
  "config.alterada": ["Configuração alterada", "config", "amarelo"],
  "certificado.alterado": ["Certificado digital alterado", "log", "amarelo"],
  "certificado.removido": ["Certificado digital removido", "log", "vermelho"],
  "pais.alterado": ["Dados do país alterados", "globo", "amarelo"],
  "modelo.criado": ["Nova versão do texto", "textos", "amarelo"],
  "modelo.publicado": ["Versão do texto publicada", "textos", "amarelo"],
  "empresa.criada": ["Empresa adicionada", "empresas", "cinza"],
  "empresa.alterada": ["Empresa ativada/desativada", "empresas", "cinza"],
  "odoo.sincronizado": ["Sincronização com o Odoo", "atualizar", "verde"],
  "odoo.testado": ["Teste de conexão com o Odoo", "atualizar", "cinza"],
  "odoo.falha": ["Falha no Odoo", "aviso", "vermelho"],
  "api.consulta": ["Lido pela API", "chave", "cinza"],
  "api.chave_criada": ["Chave de API criada", "chave", "amarelo"],
  "api.chave_revogada": ["Chave de API revogada", "chave", "vermelho"],
  "webhook.criado": ["Aviso automático criado", "atualizar", "amarelo"],
  "webhook.alterado": ["Aviso automático ligado/desligado", "atualizar", "amarelo"],
  "webhook.excluido": ["Aviso automático excluído", "atualizar", "vermelho"],
  "webhook.enviado": ["Aviso automático enviado", "atualizar", "verde"],
  "webhook.falha": ["Falha no aviso automático", "aviso", "vermelho"],
  "usuario.salvo": ["Usuário incluído/alterado", "usuarios", "amarelo"],
  "usuario.removido": ["Usuário removido", "usuarios", "amarelo"],
};

export function infoEvento(tipo: string): { rotulo: string; icone: string; tom: Tom } {
  const e = E[tipo];
  return e ? { rotulo: e[0], icone: e[1], tom: e[2] } : { rotulo: tipo, icone: "relogio", tom: "cinza" };
}

/** "Chrome 131 · Windows" a partir do user agent. */
export function navegadorCurto(ua: string | null | undefined): string {
  if (!ua) return "–";
  const nav =
    /Edg\/(\d+)/.exec(ua)?.[1] ? `Edge ${/Edg\/(\d+)/.exec(ua)![1]}` :
    /OPR\/(\d+)/.exec(ua) ? "Opera" :
    /Firefox\/(\d+)/.exec(ua) ? `Firefox ${/Firefox\/(\d+)/.exec(ua)![1]}` :
    /(?:Chrome|CriOS)\/(\d+)/.exec(ua) ? `Chrome ${/(?:Chrome|CriOS)\/(\d+)/.exec(ua)![1]}` :
    /Version\/(\d+).*Safari/.exec(ua) ? `Safari ${/Version\/(\d+)/.exec(ua)![1]}` : "Navegador";
  const so =
    /iPhone|iPad/.test(ua) ? "iPhone/iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" :
    /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return so ? `${nav} · ${so}` : nav;
}

export const fmtData = (d: Date | null | undefined, comSegundos = false) =>
  d
    ? d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: comSegundos ? "medium" : "short" })
    : "–";

export const fmtDia = (d: Date | null | undefined) =>
  d ? d.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "–";

/** Nome legível de quem fez a ação no log. */
export function nomeAtor(ator: string): string {
  if (ator === "sistema") return "Sistema";
  if (ator.startsWith("api:")) return `Integração ${ator.slice(4)}`;
  return ator;
}

const lista = (v: unknown) => (Array.isArray(v) ? v.join(", ") : typeof v === "string" ? v : "");

/** Uma linha curta e legível com o principal de cada evento (sem JSON). */
export function resumoEvento(tipo: string, dados: unknown): string | null {
  const d = (dados ?? {}) as Record<string, unknown>;
  switch (tipo) {
    case "codigo.enviado":
    case "codigo.validado":
      return d.destino ? `Para ${d.destino}` : null;
    case "codigo.invalido":
      return d.tentativa ? `Tentativa ${d.tentativa}` : null;
    case "codigo.falha_envio":
    case "email.falha":
      return "O envio não foi concluído. Tente reenviar.";
    case "email.pdf_enviado":
      return d.para ? `Para ${lista(d.para)}` : null;
    case "termo.revogado":
      return d.motivo ? `Motivo: ${d.motivo}` : null;
    case "termo.assinado":
      return d.selado ? "PDF com selo digital" : null;
    case "pdf.baixado":
      return d.por === "signatario" ? "Pelo signatário" : d.por === "painel" ? "Pelo painel" : null;
    case "webhook.enviado":
    case "webhook.falha":
      return d.webhook ? `Destino: ${d.webhook}` : null;
    default:
      return null;
  }
}
