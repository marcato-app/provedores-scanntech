"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { Textos } from "@/lib/textos";

export interface EmpresaSelecionada {
  empresaId?: string;
  nome: string;
  doc?: string | null;
  manual?: boolean;
}

interface Props {
  pais: string;
  tipo: "industria" | "distribuidor";
  rotulo: string;
  rotuloDoc: string;
  valor: EmpresaSelecionada[];
  onChange: (v: EmpresaSelecionada[]) => void;
  t: Textos;
}

/** Autocomplete com seleção múltipla. Pesquisa as empresas trazidas do Odoo. */
export function BuscaEmpresas({ pais, tipo, rotulo, rotuloDoc, valor, onChange, t }: Props) {
  const id = useId();
  const [q, setQ] = useState("");
  const [itens, setItens] = useState<{ id: string; nome: string; doc: string | null }[]>([]);
  const [aberto, setAberto] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [carregando, setCarregando] = useState(false);
  const [manual, setManual] = useState<{ nome: string; doc: string } | null>(null);
  const caixa = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setItens([]);
      return;
    }
    // respostas de buscas antigas (o usuário continuou digitando) são ignoradas
    let cancelada = false;
    const timer = setTimeout(async () => {
      setCarregando(true);
      try {
        const r = await fetch(`/api/publico/${pais}/empresas?tipo=${tipo}&q=${encodeURIComponent(q.trim())}`);
        const j = await r.json();
        if (cancelada) return;
        setItens(j.itens ?? []);
        setAtivo(0);
      } catch {
        /* falha de rede: mantém a lista atual */
      } finally {
        if (!cancelada) setCarregando(false);
      }
    }, 250);
    return () => {
      cancelada = true;
      clearTimeout(timer);
    };
  }, [q, pais, tipo]);

  useEffect(() => {
    const fora = (e: MouseEvent) => {
      if (caixa.current && !caixa.current.contains(e.target as Node)) setAberto(false);
    };
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  const escolhidos = new Set(valor.map((v) => v.empresaId).filter(Boolean));
  const opcoes = itens.filter((i) => !escolhidos.has(i.id));
  const totalOpcoes = opcoes.length + 1; // + "adicionar manualmente"

  function escolher(i: number) {
    if (i < opcoes.length) {
      const o = opcoes[i];
      onChange([...valor, { empresaId: o.id, nome: o.nome, doc: o.doc }]);
      setQ("");
      setAberto(false);
    } else {
      setManual({ nome: q.trim(), doc: "" });
      setAberto(false);
    }
  }

  return (
    <div className="campo" ref={caixa}>
      <label htmlFor={id}>{rotulo}</label>
      <div className="busca">
        <input
          id={id}
          role="combobox"
          aria-expanded={aberto}
          aria-controls={`${id}-lista`}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={t.buscarPlaceholder}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setAberto(true);
          }}
          onFocus={() => setAberto(true)}
          onKeyDown={(e) => {
            if (!aberto || q.trim().length < 2) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setAtivo((a) => (a + 1) % totalOpcoes);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setAtivo((a) => (a - 1 + totalOpcoes) % totalOpcoes);
            } else if (e.key === "Enter") {
              e.preventDefault();
              escolher(ativo);
            } else if (e.key === "Escape") setAberto(false);
          }}
        />
        {aberto && q.trim().length >= 2 && (
          <ul className="busca-lista" id={`${id}-lista`} role="listbox">
            {carregando && !opcoes.length && <li aria-disabled>…</li>}
            {opcoes.map((o, i) => (
              <li key={o.id} role="option" aria-selected={i === ativo} onMouseDown={(e) => { e.preventDefault(); escolher(i); }}>
                {o.nome} {o.doc && <span className="doc">· {o.doc}</span>}
              </li>
            ))}
            <li role="option" aria-selected={ativo === opcoes.length} className="manual" onMouseDown={(e) => { e.preventDefault(); escolher(opcoes.length); }}>
              + {t.naoEncontrei}
            </li>
          </ul>
        )}
      </div>

      {manual && (
        <div className="cartao" style={{ marginTop: 8, padding: 14 }}>
          <div className="grade-3">
            <div className="campo">
              <label>{t.nomeEmpresa}</label>
              <input value={manual.nome} onChange={(e) => setManual({ ...manual, nome: e.target.value })} />
            </div>
            <div className="campo">
              <label>{rotuloDoc}</label>
              <input value={manual.doc} onChange={(e) => setManual({ ...manual, doc: e.target.value })} />
            </div>
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              type="button"
              className="botao botao-primario"
              disabled={manual.nome.trim().length < 2}
              onClick={() => {
                onChange([...valor, { nome: manual.nome.trim(), doc: manual.doc.trim() || null, manual: true }]);
                setManual(null);
                setQ("");
              }}
            >
              {t.adicionar}
            </button>
            <button type="button" className="botao botao-claro" onClick={() => setManual(null)}>
              {t.voltar}
            </button>
          </div>
        </div>
      )}

      <div className="chips">
        {valor.length === 0 && <span style={{ fontSize: "0.85rem", opacity: 0.7 }}>{t.nenhumaEmpresa}</span>}
        {valor.map((v, i) => (
          <span key={(v.empresaId ?? "m") + i} className={`chip ${v.manual ? "manual" : ""}`}>
            {v.nome} {v.doc && <small>{v.doc}</small>}
            <button type="button" aria-label={`${t.remover} ${v.nome}`} onClick={() => onChange(valor.filter((_, j) => j !== i))}>
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
}
