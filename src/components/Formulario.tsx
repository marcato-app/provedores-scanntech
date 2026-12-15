"use client";

import { useEffect, useRef, useState } from "react";
import { PAISES, type CodigoPais, type Idioma } from "@/lib/paises";
import { TEXTOS } from "@/lib/textos";
import { BuscaEmpresas, type EmpresaSelecionada } from "./BuscaEmpresas";

interface PaisProps {
  codigo: CodigoPais;
  idioma: Idioma;
  rotuloDocEmpresa: string;
  exemploDocEmpresa: string;
  rotuloDocPessoa: string;
  exemploDocPessoa: string;
  rotuloRegiao: string;
  opcoesRegiao: string[] | null;
}

interface Dados {
  razaoSocial: string;
  docEmpresa: string;
  cidade: string;
  estado: string;
  compartilharEstoque: boolean | null;
  distribuidores: EmpresaSelecionada[];
  industrias: EmpresaSelecionada[];
  signatarioNome: string;
  signatarioEmail: string;
  signatarioDoc: string;
  signatarioCargo: string;
  signatarioTelefone: string;
  declaraPoderes: boolean;
}

const VAZIO: Dados = {
  razaoSocial: "",
  docEmpresa: "",
  cidade: "",
  estado: "",
  compartilharEstoque: null,
  distribuidores: [],
  industrias: [],
  signatarioNome: "",
  signatarioEmail: "",
  signatarioDoc: "",
  signatarioCargo: "",
  signatarioTelefone: "",
  declaraPoderes: false,
};

interface Rascunho {
  id: string;
  token: string;
  numero: number;
  html: string;
  textoHash: string;
  email: string;
}

type Etapa = 0 | 1 | 2 | 3;

export function Formulario({ pais }: { pais: PaisProps }) {
  const t = TEXTOS[pais.idioma];
  const regras = PAISES[pais.codigo];
  const chave = `termo:${pais.codigo}`;

  const [dados, setDados] = useState<Dados>(VAZIO);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [etapa, setEtapa] = useState<Etapa>(0);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [aceiteTermo, setAceiteTermo] = useState(false);
  const [aceitePrivacidade, setAceitePrivacidade] = useState(false);
  const [usarLocal, setUsarLocal] = useState(false);
  const [geo, setGeo] = useState<{ lat: number; lng: number; precisao?: number } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [espera, setEspera] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState<{ tipo: "erro" | "info" | "ok"; texto: string } | null>(null);
  const [final, setFinal] = useState<{ numero: number; hashFinal: string; email: string } | null>(null);
  const topo = useRef<HTMLDivElement>(null);

  // Guarda o preenchimento na aba (não se perde ao recarregar a página).
  useEffect(() => {
    try {
      const s = sessionStorage.getItem(chave);
      if (s) {
        const j = JSON.parse(s);
        if (j.dados) setDados({ ...VAZIO, ...j.dados });
        if (j.rascunho) setRascunho(j.rascunho);
      }
    } catch {
      /* ignora */
    }
  }, [chave]);
  useEffect(() => {
    if (etapa === 3) return;
    sessionStorage.setItem(chave, JSON.stringify({ dados, rascunho }));
  }, [dados, rascunho, chave, etapa]);

  useEffect(() => {
    if (espera <= 0) return;
    const i = setTimeout(() => setEspera((s) => s - 1), 1000);
    return () => clearTimeout(i);
  }, [espera]);

  const irPara = (e: Etapa) => {
    setEtapa(e);
    setMensagem(null);
    topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const set = <K extends keyof Dados>(k: K, v: Dados[K]) => {
    setDados((d) => ({ ...d, [k]: v }));
    if (erros[k as string]) setErros((e) => ({ ...e, [k]: "" }));
  };

  function validarLocal(): boolean {
    const e: Record<string, string> = {};
    const obrig = ["razaoSocial", "docEmpresa", "cidade", "estado", "signatarioNome", "signatarioEmail", "signatarioDoc", "signatarioCargo"] as const;
    for (const k of obrig) if (!String(dados[k]).trim()) e[k] = t.obrigatorio;
    if (dados.docEmpresa && !regras.docEmpresa.validar(dados.docEmpresa)) e.docEmpresa = t.invalido(pais.rotuloDocEmpresa);
    if (dados.signatarioDoc && !regras.docPessoa.validar(dados.signatarioDoc)) e.signatarioDoc = t.invalido(pais.rotuloDocPessoa);
    if (dados.signatarioEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dados.signatarioEmail.trim())) e.signatarioEmail = t.emailInvalido;
    if (dados.signatarioNome && dados.signatarioNome.trim().split(/\s+/).length < 2) e.signatarioNome = t.obrigatorio;
    if (dados.compartilharEstoque === null) e.compartilharEstoque = t.obrigatorio;
    if (!dados.distribuidores.length && !dados.industrias.length) e.empresas = t.informeEmpresa;
    if (!dados.declaraPoderes) e.declaraPoderes = t.obrigatorio;
    setErros(e);
    return Object.keys(e).length === 0;
  }

  async function chamar<T>(url: string, corpo: unknown): Promise<T> {
    const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      if (j.campos) setErros((e) => ({ ...e, ...Object.fromEntries(Object.entries(j.campos as Record<string, string>).map(([k, v]) => [k, v])) }));
      throw new Error(j.erro || t.erroGenerico);
    }
    return j as T;
  }

  async function continuar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!validarLocal()) {
      setMensagem({ tipo: "erro", texto: pais.idioma === "pt" ? "Confira os campos destacados." : "Revise los campos destacados." });
      return;
    }
    setOcupado(true);
    setMensagem(null);
    try {
      const corpo = {
        dados: {
          ...dados,
          compartilharEstoque: !!dados.compartilharEstoque,
          distribuidores: dados.distribuidores.map((e) => (e.empresaId ? { empresaId: e.empresaId } : { nome: e.nome, doc: e.doc ?? undefined })),
          industrias: dados.industrias.map((e) => (e.empresaId ? { empresaId: e.empresaId } : { nome: e.nome, doc: e.doc ?? undefined })),
        },
        ...(rascunho ? { id: rascunho.id, token: rascunho.token } : {}),
      };
      let r: Rascunho;
      try {
        r = await chamar<Rascunho>(`/api/publico/${pais.codigo}/termos`, corpo);
      } catch (e) {
        // rascunho antigo expirado/assinado: começa um novo
        if (rascunho) {
          r = await chamar<Rascunho>(`/api/publico/${pais.codigo}/termos`, { dados: corpo.dados });
        } else throw e;
      }
      setRascunho(r);
      setAceiteTermo(false);
      setAceitePrivacidade(false);
      irPara(1);
    } catch (e) {
      setMensagem({ tipo: "erro", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  function pedirLocalizacao(marcar: boolean) {
    setUsarLocal(marcar);
    if (!marcar) {
      setGeo(null);
      return;
    }
    if (!("geolocation" in navigator)) return;
    navigator.geolocation.getCurrentPosition(
      (p) => setGeo({ lat: Number(p.coords.latitude.toFixed(7)), lng: Number(p.coords.longitude.toFixed(7)), precisao: Math.round(p.coords.accuracy) }),
      () => {
        setUsarLocal(false);
        setGeo(null);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  async function enviarCodigo() {
    if (!rascunho) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const r = await chamar<{ email: string; reenviarEmSegundos: number; codigoTeste?: string }>(`/api/publico/termos/${rascunho.id}/codigo`, { token: rascunho.token });
      setEspera(r.reenviarEmSegundos);
      if (etapa !== 2) irPara(2);
      setMensagem(
        r.codigoTeste
          ? { tipo: "info", texto: `Ambiente de teste (sem e-mail configurado): o código é ${r.codigoTeste}` }
          : { tipo: "info", texto: t.codigoEnviado(r.email) },
      );
    } catch (e) {
      setMensagem({ tipo: "erro", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  async function assinar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!rascunho) return;
    setOcupado(true);
    setMensagem(null);
    try {
      const r = await chamar<{ numero: number; hashFinal: string; email: string }>(`/api/publico/termos/${rascunho.id}/assinar`, {
        token: rascunho.token,
        codigo: codigo.replace(/\D/g, ""),
        aceiteTermo,
        aceitePrivacidade,
        textoHash: rascunho.textoHash,
        geo: usarLocal ? geo : null,
      });
      setFinal(r);
      sessionStorage.removeItem(chave);
      irPara(3);
    } catch (e) {
      setMensagem({ tipo: "erro", texto: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  async function baixarPdf() {
    if (!rascunho) return;
    const r = await fetch(`/api/publico/termos/${rascunho.id}/pdf`, { headers: { "X-Token": rascunho.token } });
    if (!r.ok) return setMensagem({ tipo: "erro", texto: t.erroGenerico });
    const blob = await r.blob();
    const nome = /filename="([^"]+)"/.exec(r.headers.get("content-disposition") ?? "")?.[1] ?? "termo.pdf";
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function recomecar() {
    setDados(VAZIO);
    setRascunho(null);
    setFinal(null);
    setCodigo("");
    setErros({});
    irPara(0);
  }

  const campo = (k: keyof Dados, rotulo: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <div className={`campo ${erros[k] ? "erro" : ""}`}>
      <label htmlFor={`f-${k}`}>{rotulo}*</label>
      <input
        id={`f-${k}`}
        value={String(dados[k] ?? "")}
        onChange={(e) => set(k, e.target.value as never)}
        aria-invalid={!!erros[k]}
        {...props}
      />
      {erros[k] && <div className="msg-erro">{erros[k]}</div>}
    </div>
  );

  return (
    <div className="cartao-form" ref={topo}>
      {etapa < 3 && (
        <div className="etapas" aria-label="Etapas">
          {t.passos.map((p, i) => (
            <div key={p} className={`etapa ${i === etapa ? "atual" : i < etapa ? "feita" : ""}`}>
              {i + 1}. {p}
            </div>
          ))}
        </div>
      )}

      {mensagem && <div className={`alerta alerta-${mensagem.tipo}`} role={mensagem.tipo === "erro" ? "alert" : "status"}>{mensagem.texto}</div>}

      {etapa === 0 && (
        <form onSubmit={continuar} noValidate>
          <fieldset>
            <legend>{t.secaoVarejo}</legend>
            {campo("razaoSocial", t.razaoSocial, { autoComplete: "organization" })}
            {campo("docEmpresa", pais.rotuloDocEmpresa, { placeholder: pais.exemploDocEmpresa, inputMode: pais.codigo === "mx" ? "text" : "numeric" })}
            <div className="grade-3">
              {campo("cidade", t.cidade, { autoComplete: "address-level2" })}
              {pais.opcoesRegiao ? (
                <div className={`campo ${erros.estado ? "erro" : ""}`}>
                  <label htmlFor="f-estado">{pais.rotuloRegiao}*</label>
                  <select id="f-estado" value={dados.estado} onChange={(e) => set("estado", e.target.value)}>
                    <option value="">{t.selecione}</option>
                    {pais.opcoesRegiao.map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </select>
                  {erros.estado && <div className="msg-erro">{erros.estado}</div>}
                </div>
              ) : (
                campo("estado", pais.rotuloRegiao, { autoComplete: "address-level1" })
              )}
            </div>
          </fieldset>

          <fieldset>
            <legend>{t.secaoEstoque}*</legend>
            <p className="ajuda">{t.estoqueAjuda}</p>
            <div className="opcoes" role="radiogroup">
              <label className="opcao">
                <input type="radio" name="estoque" checked={dados.compartilharEstoque === true} onChange={() => set("compartilharEstoque", true)} /> {t.sim}
              </label>
              <label className="opcao">
                <input type="radio" name="estoque" checked={dados.compartilharEstoque === false} onChange={() => set("compartilharEstoque", false)} /> {t.nao}
              </label>
            </div>
            {erros.compartilharEstoque && <div className="msg-erro" style={{ color: "var(--vermelho)", fontSize: "0.8rem" }}>{erros.compartilharEstoque}</div>}
          </fieldset>

          <fieldset>
            <legend>{t.secaoEmpresas}*</legend>
            <p className="ajuda">{t.empresasAjuda}</p>
            <BuscaEmpresas
              pais={pais.codigo}
              tipo="industria"
              rotulo={t.industrias}
              rotuloDoc={pais.rotuloDocEmpresa}
              valor={dados.industrias}
              onChange={(v) => {
                set("industrias", v);
                setErros((e) => ({ ...e, empresas: "" }));
              }}
              t={t}
            />
            <BuscaEmpresas
              pais={pais.codigo}
              tipo="distribuidor"
              rotulo={t.distribuidores}
              rotuloDoc={pais.rotuloDocEmpresa}
              valor={dados.distribuidores}
              onChange={(v) => {
                set("distribuidores", v);
                setErros((e) => ({ ...e, empresas: "" }));
              }}
              t={t}
            />
            {erros.empresas && <div className="alerta alerta-erro">{erros.empresas}</div>}
          </fieldset>

          <fieldset>
            <legend>{t.secaoResponsavel}</legend>
            {campo("signatarioNome", t.nome, { autoComplete: "name" })}
            <div className="grade-2">
              {campo("signatarioDoc", pais.rotuloDocPessoa, { placeholder: pais.exemploDocPessoa })}
              {campo("signatarioCargo", t.cargo, { autoComplete: "organization-title" })}
            </div>
            <div className="grade-2">
              {campo("signatarioEmail", t.email, { type: "email", autoComplete: "email", inputMode: "email" })}
              <div className="campo">
                <label htmlFor="f-tel">{t.telefone}</label>
                <input id="f-tel" type="tel" autoComplete="tel" value={dados.signatarioTelefone} onChange={(e) => set("signatarioTelefone", e.target.value)} />
              </div>
            </div>
            <label className="check">
              <input type="checkbox" checked={dados.declaraPoderes} onChange={(e) => set("declaraPoderes", e.target.checked)} />
              <span>
                {t.declaracaoPoderes}*
                {erros.declaraPoderes && <span className="msg-erro" style={{ display: "block", color: "var(--vermelho)", fontSize: "0.8rem" }}>{erros.declaraPoderes}</span>}
              </span>
            </label>
          </fieldset>

          <div className="acoes">
            <span />
            <button type="submit" className="botao botao-primario" disabled={ocupado}>
              {ocupado ? t.aguarde : t.continuar} →
            </button>
          </div>
        </form>
      )}

      {etapa === 1 && rascunho && (
        <div>
          <h2 style={{ color: "#000" }}>{t.revisar}</h2>
          <p className="ajuda">{t.revisarAjuda}</p>
          <div className="termo-texto" tabIndex={0} dangerouslySetInnerHTML={{ __html: rascunho.html }} />
          <label className="check">
            <input type="checkbox" checked={aceiteTermo} onChange={(e) => setAceiteTermo(e.target.checked)} />
            <span>{t.aceite}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={aceitePrivacidade} onChange={(e) => setAceitePrivacidade(e.target.checked)} />
            <span>{t.aceitePrivacidade}</span>
          </label>
          <label className="check">
            <input type="checkbox" checked={usarLocal} onChange={(e) => pedirLocalizacao(e.target.checked)} />
            <span>{t.permitirLocalizacao}</span>
          </label>
          <div className="acoes">
            <button type="button" className="botao botao-claro" onClick={() => irPara(0)}>
              ← {t.voltar}
            </button>
            <button type="button" className="botao botao-primario" disabled={!aceiteTermo || !aceitePrivacidade || ocupado} onClick={enviarCodigo}>
              {ocupado ? t.enviando : t.enviarCodigo}
            </button>
          </div>
        </div>
      )}

      {etapa === 2 && rascunho && (
        <form onSubmit={assinar}>
          <h2 style={{ color: "#000" }}>{t.passos[2]}</h2>
          <div className={`campo ${erros.codigo ? "erro" : ""}`}>
            <label htmlFor="f-codigo">{t.codigo}</label>
            <input
              id="f-codigo"
              className="codigo-input"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => {
                setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6));
                setErros((x) => ({ ...x, codigo: "" }));
              }}
              autoFocus
            />
          </div>
          <div className="acoes">
            <button type="button" className="botao botao-claro" disabled={espera > 0 || ocupado} onClick={enviarCodigo}>
              {espera > 0 ? t.reenviarEm(espera) : t.reenviar}
            </button>
            <button type="submit" className="botao botao-azul" disabled={codigo.length !== 6 || ocupado}>
              {ocupado ? t.aguarde : `✍ ${t.assinar}`}
            </button>
          </div>
          <div className="acoes">
            <button type="button" className="botao botao-claro" onClick={() => irPara(1)}>
              ← {t.voltar}
            </button>
          </div>
        </form>
      )}

      {etapa === 3 && final && (
        <div className="sucesso">
          <div className="icone" aria-hidden>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
          </div>
          <h2 style={{ color: "#000" }}>{t.assinado}</h2>
          <p>{t.assinadoAjuda(final.email)}</p>
          <p>
            <strong>
              {t.numeroDocumento} {final.numero}
            </strong>
          </p>
          <p style={{ fontSize: "0.85rem", marginBottom: 4 }}>{t.hashDocumento}</p>
          <div className="hash">{final.hashFinal}</div>
          <div className="acoes" style={{ justifyContent: "center" }}>
            <button type="button" className="botao botao-primario" onClick={baixarPdf}>
              ⬇ {t.baixarPdf}
            </button>
            <a className="botao botao-borda" href="/validar">
              {t.validarDocumento}
            </a>
          </div>
          <button type="button" className="botao botao-claro" onClick={recomecar}>
            {t.novoTermo}
          </button>
        </div>
      )}
    </div>
  );
}
