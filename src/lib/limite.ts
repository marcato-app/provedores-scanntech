import { prisma } from "./db";

/** Limite simples por chave (IP + ação) guardado no banco. Devolve false se estourou. */
export async function dentroDoLimite(chave: string, maximo: number, janelaSegundos: number): Promise<boolean> {
  const agora = new Date();
  const ate = new Date(agora.getTime() + janelaSegundos * 1000);
  const linhas = await prisma.$queryRaw<{ contagem: number }[]>`
    INSERT INTO "LimiteRequisicao" ("chave", "contagem", "janelaAte")
    VALUES (${chave}, 1, ${ate})
    ON CONFLICT ("chave") DO UPDATE SET
      "contagem" = CASE WHEN "LimiteRequisicao"."janelaAte" < ${agora} THEN 1 ELSE "LimiteRequisicao"."contagem" + 1 END,
      "janelaAte" = CASE WHEN "LimiteRequisicao"."janelaAte" < ${agora} THEN ${ate} ELSE "LimiteRequisicao"."janelaAte" END
    RETURNING "contagem"`;
  return (linhas[0]?.contagem ?? 0) <= maximo;
}
