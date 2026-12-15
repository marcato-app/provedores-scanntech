import { rotaPublica } from "@/lib/api";
import { sha256 } from "@/lib/seguranca";
import { validarPorHash, ErroUsuario } from "@/lib/termos";

/** Confere um PDF (upload) ou um código SHA-256. */
export async function POST(req: Request) {
  return rotaPublica("validar", { max: 60, janelaS: 600 }, async () => {
    let hash = "";
    const tipo = req.headers.get("content-type") ?? "";
    if (tipo.includes("multipart/form-data")) {
      const form = await req.formData();
      const arq = form.get("arquivo");
      if (arq instanceof File) {
        if (arq.size > 20 * 1024 * 1024) throw new ErroUsuario("Arquivo grande demais.");
        hash = sha256(new Uint8Array(await arq.arrayBuffer()));
      } else hash = String(form.get("hash") ?? "");
    } else {
      const b = (await req.json().catch(() => ({}))) as { hash?: string };
      hash = b.hash ?? "";
    }
    const r = await validarPorHash(hash);
    return { hash: hash.trim().toLowerCase(), encontrado: !!r, termo: r };
  });
}
