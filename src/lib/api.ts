import { NextResponse } from "next/server";
import { ErroUsuario } from "./termos";
import { dentroDoLimite } from "./limite";
import { origemDaRequisicao, type Origem } from "./requisicao";

export function json(dados: unknown, status = 200) {
  return NextResponse.json(dados, { status, headers: { "Cache-Control": "no-store" } });
}

/** Executa a rota pública com limite por IP e tratamento de erro padronizado. */
export async function rotaPublica(acao: string, limite: { max: number; janelaS: number }, fn: (origem: Origem) => Promise<unknown>) {
  const origem = await origemDaRequisicao();
  try {
    if (!(await dentroDoLimite(`${acao}:${origem.ip ?? "?"}`, limite.max, limite.janelaS)))
      return json({ erro: "Muitas tentativas. Aguarde alguns minutos." }, 429);
    return json(await fn(origem));
  } catch (e) {
    if (e instanceof ErroUsuario) return json({ erro: e.message, campos: e.campos }, e.status);
    console.error(`[${acao}]`, e);
    return json({ erro: "Erro interno. Tente de novo em instantes." }, 500);
  }
}
