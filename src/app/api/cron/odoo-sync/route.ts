import { sincronizarOdoo } from "@/lib/odoo";
export const maxDuration = 300;
import { registrarEvento } from "@/lib/auditoria";
import { iguais } from "@/lib/seguranca";
import { json } from "@/lib/api";

/** Rotina agendada (ex.: a cada hora): GET com "Authorization: Bearer <CRON_SECRET>". */
export async function GET(req: Request) {
  const segredo = process.env.CRON_SECRET;
  const enviado = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!segredo || !iguais(enviado, segredo)) return json({ erro: "Não autorizado" }, 401);
  try {
    const r = await sincronizarOdoo();
    await registrarEvento({ tipo: "odoo.sincronizado", ator: "rotina", dados: r });
    return json(r);
  } catch (e) {
    await registrarEvento({ tipo: "odoo.falha", ator: "rotina", dados: { erro: (e as Error).message } });
    return json({ erro: (e as Error).message }, 502);
  }
}
