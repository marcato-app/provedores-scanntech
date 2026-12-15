"use client";

import { useState } from "react";
import { Icone } from "./Icone";

export function Copiar({ texto, rotulo = "Copiar" }: { texto: string; rotulo?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-sec btn-p"
      onClick={async () => {
        await navigator.clipboard.writeText(texto);
        setOk(true);
        setTimeout(() => setOk(false), 1800);
      }}
    >
      <Icone nome={ok ? "ok" : "termos"} tamanho={14} /> {ok ? "Copiado" : rotulo}
    </button>
  );
}
