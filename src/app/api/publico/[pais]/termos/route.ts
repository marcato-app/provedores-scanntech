import { rotaPublica } from "@/lib/api";
import { salvarRascunho } from "@/lib/termos";

/** Cria o termo (ou atualiza o rascunho, se vier id + token) e devolve o texto para revisão. */
export async function POST(req: Request, { params }: { params: Promise<{ pais: string }> }) {
  const { pais } = await params;
  return rotaPublica("termo-salvar", { max: 30, janelaS: 600 }, async (origem) => {
    const corpo = (await req.json().catch(() => ({}))) as { dados?: unknown; id?: string; token?: string };
    const existente = corpo.id && corpo.token ? { id: corpo.id, token: corpo.token } : undefined;
    const r = await salvarRascunho(pais, corpo.dados, origem, existente);
    return r;
  });
}
