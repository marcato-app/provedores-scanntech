"use client";

import { useState } from "react";
import { TEXTOS } from "@/lib/textos";

interface Resultado {
  hash: string;
  encontrado: boolean;
  termo: null | {
    numero: number;
    pais: string;
    razaoSocial: string;
    docEmpresa: string;
    signatario: string;
    assinadoEm: string | null;
    hashOriginal: string | null;
    selado: boolean;
    revogado: boolean;
  };
}

export function Validador() {
  const [idioma, setIdioma] = useState<"pt" | "es">("pt");
  const t = TEXTOS[idioma];
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [hash, setHash] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [res, setRes] = useState<Resultado | null>(null);
  const [erro, setErro] = useState("");

  async function conferir(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro("");
    setRes(null);
    try {
      const fd = new FormData();
      if (arquivo) fd.append("arquivo", arquivo);
      else fd.append("hash", hash);
      const r = await fetch("/api/publico/validar", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.erro || t.erroGenerico);
      setRes(j);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div>
      <form className="cartao-form" onSubmit={conferir}>
        <div className="idiomas">
          <button type="button" className={idioma === "pt" ? "ativo" : ""} onClick={() => setIdioma("pt")}>Português</button>
          <button type="button" className={idioma === "es" ? "ativo" : ""} onClick={() => setIdioma("es")}>Español</button>
        </div>
        <h2>{t.validarTitulo}</h2>
        <p className="ajuda" style={{ margin: "0 0 20px" }}>{t.validarAjuda}</p>
        <div className="campo">
          <label htmlFor="v-arq">{t.arquivoPdf}</label>
          <input id="v-arq" type="file" accept="application/pdf" onChange={(e) => setArquivo(e.target.files?.[0] ?? null)} />
        </div>
        <div className="campo">
          <label htmlFor="v-hash">{t.ouCodigo}</label>
          <input id="v-hash" value={hash} onChange={(e) => setHash(e.target.value)} disabled={!!arquivo} placeholder="SHA-256" />
        </div>
        <button className="botao botao-primario" disabled={ocupado || (!arquivo && hash.trim().length !== 64)}>
          {ocupado ? t.aguarde : t.conferir}
        </button>
      </form>

      {erro && <div className="alerta alerta-erro" style={{ marginTop: 16 }}>{erro}</div>}
      {res && !res.encontrado && (
        <div className="alerta alerta-erro" style={{ marginTop: 16 }}>
          <strong>{t.naoAutentico}</strong>
          <br />
          {t.naoAutenticoAjuda}
          <div className="hash" style={{ marginTop: 8 }}>SHA-256: {res.hash}</div>
        </div>
      )}
      {res?.termo && (
        <div className={`alerta ${res.termo.revogado ? "alerta-aviso" : "alerta-ok"}`} style={{ marginTop: 16 }}>
          <strong style={{ fontSize: "1.1rem" }}>✔ {t.autentico}</strong>
          {res.termo.revogado && <p><strong>{t.revogado}</strong></p>}
          <dl className="dados">
            <dt>{t.numeroDocumento}</dt>
            <dd>{res.termo.numero} · {res.termo.pais}</dd>
            <dt>{t.empresa}</dt>
            <dd>{res.termo.razaoSocial} · {res.termo.docEmpresa}</dd>
            <dt>{t.assinadoPor}</dt>
            <dd>{res.termo.signatario} {res.termo.assinadoEm && `· ${res.termo.assinadoEm}`}</dd>
            <dt>SHA-256</dt>
            <dd className="hash">{res.hash}</dd>
          </dl>
        </div>
      )}
    </div>
  );
}
