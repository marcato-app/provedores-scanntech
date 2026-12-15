import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { analisar, trechos as trechosDe, type Trecho } from "./modelo";
import { LOGO_PATHS } from "./logo";

const A4: [number, number] = [595.28, 841.89];
const MARGEM = 56;
const LARGURA = A4[0] - MARGEM * 2;
const AZUL = rgb(0.02, 0.31, 0.88); // #054FE1
const CINZA = rgb(0.29, 0.29, 0.29);
const CINZA_CLARO = rgb(0.55, 0.55, 0.55);
const PRETO = rgb(0, 0, 0);

interface Fontes {
  normal: PDFFont;
  negrito: PDFFont;
  mono: PDFFont;
}

/** Troca caracteres que a fonte padrão do PDF não tem (emoji, etc.). */
function seguro(fonte: PDFFont, texto: string): string {
  const conjunto = new Set(fonte.getCharacterSet());
  let r = "";
  for (const ch of texto.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (conjunto.has(cp)) r += ch;
    else if (/\s/.test(ch)) r += " ";
    else {
      const semAcento = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      r += semAcento && [...semAcento].every((c) => conjunto.has(c.codePointAt(0)!)) ? semAcento : "?";
    }
  }
  return r;
}

class Escritor {
  doc: PDFDocument;
  f: Fontes;
  pagina!: PDFPage;
  y = 0;
  rodape: string;

  constructor(doc: PDFDocument, f: Fontes, rodape: string) {
    this.doc = doc;
    this.f = f;
    this.rodape = rodape;
    this.novaPagina();
  }

  novaPagina() {
    this.pagina = this.doc.addPage(A4);
    this.y = A4[1] - MARGEM;
    // logo
    for (const d of LOGO_PATHS) this.pagina.drawSvgPath(d, { x: MARGEM, y: A4[1] - 30, scale: 0.36, color: AZUL });
    this.pagina.drawText("scanntech", { x: MARGEM + 22, y: A4[1] - 45, size: 13, font: this.f.negrito, color: AZUL });
    this.y = A4[1] - MARGEM - 26;
  }

  garantir(altura: number) {
    if (this.y - altura < MARGEM + 24) this.novaPagina();
  }

  /** Escreve trechos com quebra de linha por palavra, mantendo negrito. */
  texto(ts: Trecho[], o: { tamanho?: number; x?: number; largura?: number; centralizar?: boolean; cor?: ReturnType<typeof rgb>; entrelinha?: number; forcarNegrito?: boolean } = {}) {
    const tam = o.tamanho ?? 10;
    const x0 = o.x ?? MARGEM;
    const larg = o.largura ?? LARGURA - (x0 - MARGEM);
    const ent = o.entrelinha ?? tam * 1.45;
    type Palavra = { t: string; fonte: PDFFont; w: number };
    const palavras: Palavra[] = [];
    for (const tr of ts) {
      const fonte = tr.negrito || o.forcarNegrito ? this.f.negrito : this.f.normal;
      const partes = seguro(fonte, tr.texto).split(/(\s+)/);
      for (const p of partes) {
        if (p === "") continue;
        if (/^\s+$/.test(p)) palavras.push({ t: " ", fonte, w: fonte.widthOfTextAtSize(" ", tam) * 1.2 });
        else palavras.push({ t: p, fonte, w: fonte.widthOfTextAtSize(p, tam) });
      }
    }
    const linhas: Palavra[][] = [];
    let atual: Palavra[] = [];
    let w = 0;
    for (const p of palavras) {
      if (p.t === " " && atual.length === 0) continue;
      if (p.t !== " " && w + p.w > larg && atual.length) {
        while (atual.length && atual[atual.length - 1].t === " ") atual.pop();
        linhas.push(atual);
        atual = [];
        w = 0;
      }
      // palavra maior que a linha: corta
      if (p.t !== " " && p.w > larg) {
        let resto = p.t;
        while (resto) {
          let n = resto.length;
          while (n > 1 && p.fonte.widthOfTextAtSize(resto.slice(0, n), tam) > larg) n--;
          linhas.push([{ t: resto.slice(0, n), fonte: p.fonte, w: p.fonte.widthOfTextAtSize(resto.slice(0, n), tam) }]);
          resto = resto.slice(n);
        }
        continue;
      }
      atual.push(p);
      w += p.w;
    }
    while (atual.length && atual[atual.length - 1].t === " ") atual.pop();
    if (atual.length) linhas.push(atual);

    for (const linha of linhas) {
      this.garantir(ent);
      const total = linha.reduce((a, p) => a + p.w, 0);
      let x = o.centralizar ? x0 + (larg - total) / 2 : x0;
      for (const p of linha) {
        if (p.t !== " ") this.pagina.drawText(p.t, { x, y: this.y - tam, size: tam, font: p.fonte, color: o.cor ?? PRETO });
        x += p.w;
      }
      this.y -= ent;
    }
  }

  espaco(h: number) {
    this.y -= h;
  }

  linha() {
    this.garantir(10);
    this.pagina.drawLine({ start: { x: MARGEM, y: this.y }, end: { x: A4[0] - MARGEM, y: this.y }, thickness: 0.5, color: CINZA_CLARO });
    this.y -= 10;
  }

  caixa(esq: Trecho[], dir: Trecho[]) {
    const tam = 10;
    const altura = 34;
    this.garantir(altura + 6);
    const topo = this.y;
    const larguraEsq = LARGURA * 0.65;
    this.pagina.drawRectangle({ x: MARGEM + 20, y: topo - altura, width: LARGURA - 20, height: altura, borderColor: PRETO, borderWidth: 0.8 });
    this.pagina.drawLine({ start: { x: MARGEM + 20 + larguraEsq, y: topo }, end: { x: MARGEM + 20 + larguraEsq, y: topo - altura }, thickness: 0.8, color: PRETO });
    const yAntes = this.y;
    this.y = topo - 6;
    this.texto(esq, { x: MARGEM + 26, largura: larguraEsq - 12, tamanho: tam, entrelinha: 12 });
    this.y = topo - 6;
    this.texto(dir, { x: MARGEM + 26 + larguraEsq, largura: LARGURA - 20 - larguraEsq - 12, tamanho: tam, entrelinha: 12, centralizar: true, forcarNegrito: true });
    this.y = Math.min(yAntes - altura, this.y) - 8;
  }

  finalizarRodapes() {
    const paginas = this.doc.getPages();
    paginas.forEach((p, i) => {
      const t = seguro(this.f.normal, `${this.rodape}  ·  ${i + 1}/${paginas.length}`);
      p.drawText(t, { x: MARGEM, y: 28, size: 7.5, font: this.f.normal, color: CINZA_CLARO });
    });
  }
}

async function novoDocumento(titulo: string, data: Date) {
  const doc = await PDFDocument.create();
  doc.setTitle(titulo);
  doc.setAuthor("Scanntech");
  doc.setProducer("Scanntech Termos de Autorização");
  doc.setCreator("Scanntech Termos de Autorização");
  doc.setCreationDate(data);
  doc.setModificationDate(data);
  const f: Fontes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrito: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  return { doc, f };
}

/** PDF do termo, só o texto aceito (é o "documento original" cujo hash vai no registro). */
export async function gerarPdfTermo(p: { titulo: string; texto: string; rodape: string; data: Date }): Promise<Uint8Array> {
  const { doc, f } = await novoDocumento(p.titulo, p.data);
  const e = new Escritor(doc, f, p.rodape);
  const blocos = analisar(p.texto);
  for (const b of blocos) {
    switch (b.tipo) {
      case "titulo":
        e.texto(b.trechos, { tamanho: 12, centralizar: true, forcarNegrito: true, entrelinha: 16 });
        break;
      case "secao":
        e.espaco(6);
        e.garantir(40);
        e.texto(b.trechos, { tamanho: 10.5, forcarNegrito: true });
        break;
      case "recuado":
        e.texto(b.trechos, { x: MARGEM + 34, tamanho: 10 });
        e.espaco(5);
        break;
      case "item":
        e.texto(b.trechos, { x: MARGEM + 60, tamanho: 10 });
        e.espaco(3);
        break;
      case "caixa":
        e.espaco(2);
        e.caixa(b.esquerda, b.direita);
        break;
      default:
        e.texto(b.trechos, { tamanho: 10 });
        e.espaco(6);
    }
    if (b.tipo === "titulo") e.espaco(2);
  }
  e.finalizarRodapes();
  return doc.save({ useObjectStreams: false });
}

export interface LinhaRegistro {
  quando: string;
  descricao: string;
}

export interface DadosRegistro {
  idioma: "pt" | "es";
  tituloDocumento: string;
  id: string;
  numero: number;
  hashOriginal: string;
  signatario: { nome: string; rotuloDoc: string; doc: string; email: string; cargo: string; quando: string };
  eventos: LinhaRegistro[];
  baseLegal: string;
  urlValidacao: string;
  fuso: string;
  selado: boolean;
}

const ROT = {
  pt: {
    registro: "Registro de assinatura eletrônica",
    documento: "Documento",
    numero: "Nº",
    hash: "Hash do documento original (SHA-256)",
    assinaturas: "Assinaturas",
    assinou: "Assinou como parte em",
    log: "Log",
    autenticacao: "Pontos de autenticação: código enviado ao e-mail, nome completo, documento, endereço IP e navegador.",
    validade: "Documento assinado eletronicamente com validade jurídica",
    baseLegal: "Base legal",
    conferir: "Para conferir a autenticidade, acesse",
    conferir2: "e envie este PDF ou informe o código de verificação. Qualquer alteração no arquivo invalida a verificação.",
    selo: "Este arquivo foi selado digitalmente com o certificado da Scanntech (PAdES).",
    parte: "Este registro é parte integrante do documento acima.",
    fuso: "Datas e horários no fuso",
  },
  es: {
    registro: "Registro de firma electrónica",
    documento: "Documento",
    numero: "N.º",
    hash: "Hash del documento original (SHA-256)",
    assinaturas: "Firmas",
    assinou: "Firmó como parte el",
    log: "Registro de eventos",
    autenticacao: "Puntos de autenticación: código enviado al correo, nombre completo, documento, dirección IP y navegador.",
    validade: "Documento firmado electrónicamente",
    baseLegal: "Marco legal",
    conferir: "Para verificar la autenticidad, ingrese a",
    conferir2: "y suba este PDF o indique el código de verificación. Cualquier modificación del archivo invalida la verificación.",
    selo: "Este archivo fue sellado digitalmente con el certificado de Scanntech (PAdES).",
    parte: "Este registro es parte integrante del documento anterior.",
    fuso: "Fechas y horas en la zona",
  },
};

/** Junta o termo com a página de registro (log). Devolve o PDF final, ainda sem selo. */
export async function anexarRegistro(original: Uint8Array, r: DadosRegistro, data: Date): Promise<Uint8Array> {
  const t = ROT[r.idioma];
  const doc = await PDFDocument.load(original, { updateMetadata: false });
  doc.setModificationDate(data);
  const f: Fontes = {
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrito: await doc.embedFont(StandardFonts.HelveticaBold),
    mono: await doc.embedFont(StandardFonts.Courier),
  };
  const paginasTermo = doc.getPageCount();
  const e = new Escritor(doc, f, `${t.registro} · ${r.id}`);
  const T = (s: string) => trechosDe(s);

  e.texto(T(`${t.fuso} ${r.fuso}`), { tamanho: 8, cor: CINZA_CLARO });
  e.espaco(6);
  e.texto(T(r.tituloDocumento), { tamanho: 14, forcarNegrito: true, entrelinha: 18 });
  e.texto(T(`${t.documento} ${t.numero} ${r.numero}  ·  ID ${r.id}`), { tamanho: 9, cor: CINZA });
  e.texto([{ texto: `${t.hash}: `, negrito: true }, { texto: r.hashOriginal, negrito: false }], { tamanho: 8, cor: CINZA });
  e.espaco(8);
  e.linha();
  e.texto(T(t.assinaturas), { tamanho: 13, forcarNegrito: true, entrelinha: 20 });
  e.texto(T(`• ${r.signatario.nome.toUpperCase()}`), { tamanho: 10.5, forcarNegrito: true, x: MARGEM + 10 });
  e.texto(T(`${r.signatario.rotuloDoc}: ${r.signatario.doc}  ·  ${r.signatario.cargo}  ·  ${r.signatario.email}`), { tamanho: 9, x: MARGEM + 22, cor: CINZA });
  e.texto(T(`${t.assinou} ${r.signatario.quando}`), { tamanho: 9, x: MARGEM + 22, cor: CINZA });
  e.espaco(8);
  e.linha();
  e.texto(T(t.log), { tamanho: 13, forcarNegrito: true, entrelinha: 20 });
  for (const ev of r.eventos) {
    // duas colunas: data à esquerda, descrição à direita (evita quebrar no meio de uma página)
    e.garantir(40);
    const yInicio = e.y;
    const pagina = e.pagina;
    e.texto(T(ev.quando), { tamanho: 8.5, largura: 118, cor: CINZA_CLARO });
    const yQuando = e.y;
    e.y = yInicio;
    e.texto(T(ev.descricao), { tamanho: 8.5, x: MARGEM + 125 });
    e.y = (e.pagina === pagina ? Math.min(e.y, yQuando) : e.y) - 5;
  }
  e.espaco(4);
  e.texto(T(t.autenticacao), { tamanho: 8.5, cor: CINZA });
  e.espaco(8);
  e.linha();
  e.texto(T(t.validade), { tamanho: 9.5, forcarNegrito: true });
  e.texto([{ texto: `${t.baseLegal}: `, negrito: true }, { texto: r.baseLegal + ".", negrito: false }], { tamanho: 8.5, cor: CINZA });
  e.texto(T(`${t.conferir} ${r.urlValidacao} ${t.conferir2}`), { tamanho: 8.5, cor: CINZA });
  if (r.selado) e.texto(T(t.selo), { tamanho: 8.5, cor: CINZA });
  e.texto(T(t.parte), { tamanho: 8.5, cor: CINZA });

  // rodapé só nas páginas novas
  const paginas = doc.getPages();
  const novas = paginas.slice(paginasTermo);
  novas.forEach((p, i) => {
    p.drawText(seguro(f.normal, `${t.registro} · ${r.id}  ·  ${i + 1}/${novas.length}`), { x: MARGEM, y: 28, size: 7.5, font: f.normal, color: CINZA_CLARO });
  });
  return doc.save({ useObjectStreams: false });
}
