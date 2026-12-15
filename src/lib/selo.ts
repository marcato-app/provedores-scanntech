import { PDFDocument } from "pdf-lib";
import { lerConfigs } from "./config";

/**
 * Sela o PDF com o certificado da Scanntech (assinatura digital PAdES, ETSI.CAdES.detached).
 * Com um e-CNPJ ICP-Brasil, qualquer alteração posterior no arquivo aparece nos leitores
 * de PDF (Adobe, validar.iti.gov.br). Sem certificado configurado, devolve o PDF como está.
 */
export async function selarPdf(pdf: Uint8Array, p: { motivo: string; local: string; data: Date }): Promise<{ pdf: Uint8Array; selado: boolean }> {
  const c = await lerConfigs(["certificadoP12", "certificadoSenha", "certificadoNome"]);
  if (!c.certificadoP12) return { pdf, selado: false };

  const [{ default: signpdf }, { P12Signer }, { pdflibAddPlaceholder }, { SUBFILTER_ETSI_CADES_DETACHED }] = await Promise.all([
    import("@signpdf/signpdf"),
    import("@signpdf/signer-p12"),
    import("@signpdf/placeholder-pdf-lib"),
    import("@signpdf/utils"),
  ]);

  const doc = await PDFDocument.load(pdf, { updateMetadata: false });
  pdflibAddPlaceholder({
    pdfDoc: doc,
    reason: p.motivo,
    contactInfo: "",
    name: c.certificadoNome || "Scanntech",
    location: p.local,
    signingTime: p.data,
    subFilter: SUBFILTER_ETSI_CADES_DETACHED,
    signatureLength: 16384,
    appName: "Scanntech Termos de Autorização",
  });
  const comEspaco = await doc.save({ useObjectStreams: false });
  const assinante = new P12Signer(Buffer.from(c.certificadoP12, "base64"), { passphrase: c.certificadoSenha });
  const assinado = await signpdf.sign(Buffer.from(comEspaco), assinante, p.data);
  return { pdf: new Uint8Array(assinado), selado: true };
}

export async function certificadoConfigurado(): Promise<boolean> {
  const c = await lerConfigs(["certificadoP12"]);
  return !!c.certificadoP12;
}

/** Confere se o .p12 abre com a senha informada (usado ao salvar no painel). */
export async function testarCertificado(p12Base64: string, senha: string): Promise<{ ok: boolean; mensagem: string }> {
  try {
    const forge = (await import("node-forge")).default;
    const der = forge.util.decode64(p12Base64);
    const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(der), false, senha);
    const bags = p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [];
    const cert = bags[0]?.cert;
    if (!cert) return { ok: false, mensagem: "O arquivo não tem certificado." };
    const cn = cert.subject.getField("CN")?.value ?? "";
    const validade = cert.validity.notAfter;
    if (validade < new Date()) return { ok: false, mensagem: `Certificado vencido em ${validade.toLocaleDateString("pt-BR")}.` };
    return { ok: true, mensagem: `${cn} · válido até ${validade.toLocaleDateString("pt-BR")}` };
  } catch (e) {
    return { ok: false, mensagem: "Não foi possível abrir o certificado: confira o arquivo e a senha." };
  }
}
