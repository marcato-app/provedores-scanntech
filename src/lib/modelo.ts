/**
 * Formato do texto do termo (simples, para o jurídico editar no painel):
 *   # Título              → título centralizado
 *   ## Seção              → título de seção
 *   > texto               → parágrafo recuado (itens (i), (ii)…)
 *   - texto               → item de lista recuado
 *   [caixa] texto | valor → quadro com duas colunas
 *   **negrito**           → negrito
 *   {{campo}}             → trocado pelos dados preenchidos
 * Parágrafos são separados por uma linha em branco.
 */

export interface DadosModelo {
  razao_social: string;
  doc_empresa: string;
  rotulo_doc_empresa: string;
  cidade: string;
  estado: string;
  empresa_scanntech: string;
  doc_scanntech: string;
  cidade_scanntech: string;
  estado_scanntech: string;
  estoque_sim: string;
  estoque_nao: string;
  distribuidores: string;
  industrias: string;
  signatario_nome: string;
  signatario_doc: string;
  rotulo_doc_pessoa: string;
  signatario_cargo: string;
  signatario_email: string;
  data: string;
}

export const CAMPOS_MODELO: (keyof DadosModelo)[] = [
  "razao_social", "doc_empresa", "rotulo_doc_empresa", "cidade", "estado",
  "empresa_scanntech", "doc_scanntech", "cidade_scanntech", "estado_scanntech",
  "estoque_sim", "estoque_nao", "distribuidores", "industrias",
  "signatario_nome", "signatario_doc", "rotulo_doc_pessoa", "signatario_cargo", "signatario_email", "data",
];

/** Tira caracteres de marcação do que a pessoa digitou, para não alterar a formatação do termo. */
const limparValor = (v: string) => v.replace(/[*{}\[\]|#>]/g, "").replace(/\s+/g, " ").trim();

export function renderizarModelo(corpo: string, dados: DadosModelo): string {
  return corpo.replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (m, campo: string) =>
    campo in dados ? limparValor(String(dados[campo as keyof DadosModelo])) : m,
  );
}

export function camposDesconhecidos(corpo: string): string[] {
  const achados = [...corpo.matchAll(/\{\{\s*([a-z_]+)\s*\}\}/g)].map((m) => m[1]);
  return [...new Set(achados.filter((c) => !CAMPOS_MODELO.includes(c as keyof DadosModelo)))];
}

// ---------- estrutura comum para HTML e PDF ----------

export type Trecho = { texto: string; negrito: boolean };
export type Bloco =
  | { tipo: "titulo"; trechos: Trecho[] }
  | { tipo: "secao"; trechos: Trecho[] }
  | { tipo: "paragrafo"; trechos: Trecho[] }
  | { tipo: "recuado"; trechos: Trecho[] }
  | { tipo: "item"; trechos: Trecho[] }
  | { tipo: "caixa"; esquerda: Trecho[]; direita: Trecho[] };

export function trechos(linha: string): Trecho[] {
  const partes = linha.split("**");
  return partes.map((texto, i) => ({ texto, negrito: i % 2 === 1 })).filter((t) => t.texto !== "");
}

export function analisar(texto: string): Bloco[] {
  const blocos: Bloco[] = [];
  for (const bruto of texto.replace(/\r\n/g, "\n").split(/\n\s*\n/)) {
    const linhas = bruto.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!linhas.length) continue;
    // Linhas de título/seção/item contam isoladamente; as demais se juntam num parágrafo.
    let acumulado: string[] = [];
    let tipoAcumulado: "paragrafo" | "recuado" = "paragrafo";
    const fechar = () => {
      if (acumulado.length) blocos.push({ tipo: tipoAcumulado, trechos: trechos(acumulado.join(" ")) });
      acumulado = [];
    };
    for (const l of linhas) {
      if (l.startsWith("## ")) { fechar(); blocos.push({ tipo: "secao", trechos: trechos(l.slice(3)) }); }
      else if (l.startsWith("# ")) { fechar(); blocos.push({ tipo: "titulo", trechos: trechos(l.slice(2)) }); }
      else if (l.startsWith("- ")) { fechar(); blocos.push({ tipo: "item", trechos: trechos(l.slice(2)) }); }
      else if (l.startsWith("[caixa]")) {
        fechar();
        const [e, d = ""] = l.slice(7).split("|");
        blocos.push({ tipo: "caixa", esquerda: trechos(e.trim()), direita: trechos(d.trim()) });
      } else if (l.startsWith("> ")) {
        if (tipoAcumulado !== "recuado") fechar();
        tipoAcumulado = "recuado";
        acumulado.push(l.slice(2));
      } else {
        if (tipoAcumulado !== "paragrafo") fechar();
        tipoAcumulado = "paragrafo";
        acumulado.push(l);
      }
    }
    fechar();
  }
  return blocos;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const html = (ts: Trecho[]) => ts.map((t) => (t.negrito ? `<strong>${esc(t.texto)}</strong>` : esc(t.texto))).join("");

/** HTML seguro (tudo escapado) para mostrar o termo na tela de revisão. */
export function paraHtml(texto: string): string {
  return analisar(texto)
    .map((b) => {
      switch (b.tipo) {
        case "titulo": return `<h2 class="termo-titulo">${html(b.trechos)}</h2>`;
        case "secao": return `<h3 class="termo-secao">${html(b.trechos)}</h3>`;
        case "recuado": return `<p class="termo-recuado">${html(b.trechos)}</p>`;
        case "item": return `<p class="termo-item">${html(b.trechos)}</p>`;
        case "caixa": return `<div class="termo-caixa"><div>${html(b.esquerda)}</div><div><strong>${html(b.direita)}</strong></div></div>`;
        default: return `<p>${html(b.trechos)}</p>`;
      }
    })
    .join("\n");
}
