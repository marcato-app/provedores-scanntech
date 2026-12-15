import { rotaPublica } from "@/lib/api";
import { enviarCodigo } from "@/lib/termos";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return rotaPublica("codigo", { max: 10, janelaS: 900 }, async (origem) => {
    const { token } = (await req.json().catch(() => ({}))) as { token?: string };
    return enviarCodigo(id, token ?? "", origem);
  });
}
