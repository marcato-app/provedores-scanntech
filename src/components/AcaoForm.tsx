"use client";

import { useActionState, useState, useTransition } from "react";
import { useFormStatus } from "react-dom";
import { Copiar } from "@/components/admin/Copiar";
import type { Retorno } from "@/app/admin/acoes";

type Acao = (anterior: Retorno | null, f: FormData) => Promise<Retorno>;

/** Formulário de server action com mensagem de retorno (ok/erro). */
export function AcaoForm({ acao, children, className, confirmar, id }: { acao: Acao; children: React.ReactNode; className?: string; confirmar?: string; id?: string }) {
  const [estado, executar] = useActionState(acao, null);
  return (
    <form
      action={executar}
      className={className}
      id={id}
      onSubmit={(e) => {
        if (confirmar && !window.confirm(confirmar)) e.preventDefault();
      }}
    >
      {estado && <div className={`alerta ${estado.ok ? "alerta-ok" : "alerta-erro"}`}>{estado.mensagem}</div>}
      {estado?.segredo && (
        <div className="segredo-unico">
          <code>{estado.segredo}</code>
          <Copiar texto={estado.segredo} />
        </div>
      )}
      {children}
    </form>
  );
}

export function Enviar({ children, className = "botao botao-azul" }: { children: React.ReactNode; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button className={className} disabled={pending}>
      {pending ? "Aguarde…" : children}
    </button>
  );
}

/** Botão que executa uma ação sem campos e mostra o resultado. */
export function BotaoAcao({ acao, children, className = "botao botao-borda" }: { acao: () => Promise<Retorno>; children: React.ReactNode; className?: string }) {
  const [pendente, iniciar] = useTransition();
  const [r, setR] = useState<Retorno | null>(null);
  return (
    <div>
      <button type="button" className={className} disabled={pendente} onClick={() => iniciar(async () => setR(await acao()))}>
        {pendente ? "Aguarde…" : children}
      </button>
      {r && <div className={`alerta ${r.ok ? "alerta-ok" : "alerta-erro"}`} style={{ marginTop: 10 }}>{r.mensagem}</div>}
    </div>
  );
}
