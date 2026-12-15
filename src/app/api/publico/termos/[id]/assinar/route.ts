import { rotaPublica } from "@/lib/api";
import { assinar } from "@/lib/termos";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return rotaPublica("assinar", { max: 20, janelaS: 900 }, async (origem) => {
    const corpo = (await req.json().catch(() => ({}))) as { token?: string };
    return assinar(id, corpo.token ?? "", corpo, origem);
  });
}
