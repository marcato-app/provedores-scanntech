import { prisma } from "./db";
import { lerConfigs } from "./config";
import { CODIGOS_PAIS, type CodigoPais } from "./paises";
import { TipoEmpresa } from "@prisma/client";

/**
 * Cliente do Odoo. Suporta:
 * - API REST Scanntech (/rest_api/<endpoint>, chave no cabeçalho X-API-KEY), a mesma usada
 *   pelo app Liberação de Provedores: listas prontas de indústrias (sc_industria) e distribuidores (sc_distribuidor);
 * - API JSON-2 (Odoo 19+, chave no cabeçalho Authorization);
 * - JSON-RPC clássico (até o 18, usuário + chave de API).
 */
export async function clienteOdoo() {
  const c = await lerConfigs([
    "odooUrl",
    "odooBanco",
    "odooProtocolo",
    "odooUsuario",
    "odooChave",
    "odooModelo",
    "odooCampoNome",
    "odooCampoDoc",
    "odooDominioIndustria",
    "odooDominioDistribuidor",
    "odooEndpointIndustria",
    "odooEndpointDistribuidor",
    "odooPaises",
  ]);
  const url = c.odooUrl.replace(/\/+$/, "");
  if (!url) throw new Error("Endereço do Odoo não configurado (Configurações → Odoo).");
  if (!c.odooChave) throw new Error("Chave de API do Odoo não configurada (Configurações → Odoo).");

  const post = async (endereco: string, corpo: unknown, cabecalhos: Record<string, string> = {}) => {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 20_000);
    try {
      const r = await fetch(endereco, {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8", ...cabecalhos },
        body: JSON.stringify(corpo),
        signal: ctrl.signal,
      });
      const txt = await r.text();
      let j: unknown = null;
      try {
        j = JSON.parse(txt);
      } catch {
        /* resposta não-JSON */
      }
      return { status: r.status, j: j as Record<string, unknown> | null, txt: txt.slice(0, 300) };
    } catch (e) {
      throw new Error(`Sem acesso ao Odoo (${url}): ${(e as Error).message}`);
    } finally {
      clearTimeout(t);
    }
  };

  let uid: number | null = null;
  const POSICIONAIS: Record<string, string[]> = { search_read: ["domain"], search_count: ["domain"], read: ["ids"], fields_get: [] };

  async function chamar<T = unknown>(modelo: string, metodo: string, args: Record<string, unknown> = {}): Promise<T> {
    if (c.odooProtocolo === "json2") {
      const h: Record<string, string> = { Authorization: `bearer ${c.odooChave}` };
      if (c.odooBanco) h["X-Odoo-Database"] = c.odooBanco;
      const r = await post(`${url}/json/2/${modelo}/${metodo}`, args, h);
      if (r.status !== 200) {
        const msg = (r.j && ((r.j.message as string) || (r.j.name as string))) || r.txt;
        throw new Error(`Odoo respondeu ${r.status}: ${msg}`);
      }
      return r.j as T;
    }
    // JSON-RPC
    if (uid == null) {
      const l = await post(`${url}/jsonrpc`, {
        jsonrpc: "2.0",
        method: "call",
        params: { service: "common", method: "authenticate", args: [c.odooBanco, c.odooUsuario, c.odooChave, {}] },
        id: 1,
      });
      uid = (l.j?.result as number) || null;
      if (!uid) throw new Error("Odoo recusou o login (confira banco, usuário e chave).");
    }
    const pos = (POSICIONAIS[metodo] ?? []).map((k) => args[k]);
    const kw = Object.fromEntries(Object.entries(args).filter(([k]) => !(POSICIONAIS[metodo] ?? []).includes(k)));
    const r = await post(`${url}/jsonrpc`, {
      jsonrpc: "2.0",
      method: "call",
      params: { service: "object", method: "execute_kw", args: [c.odooBanco, uid, c.odooChave, modelo, metodo, pos, kw] },
      id: 2,
    });
    const err = r.j?.error as { data?: { message?: string }; message?: string } | undefined;
    if (err) throw new Error(`Odoo: ${err.data?.message || err.message}`);
    return r.j?.result as T;
  }

  /** API REST Scanntech: GET <url>/rest_api/<endpoint>?limit=&offset= → lista de registros. */
  async function listarRest(endpoint: string, limit: number, offset: number): Promise<Record<string, unknown>[]> {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 30_000);
    let r: Response;
    try {
      r = await fetch(`${url}/rest_api/${encodeURIComponent(endpoint)}?limit=${limit}&offset=${offset}`, {
        headers: { "X-API-KEY": c.odooChave, Accept: "application/json" },
        signal: ctrl.signal,
      });
    } catch (e) {
      throw new Error(`Sem acesso ao Odoo (${url}): ${(e as Error).message}`);
    } finally {
      clearTimeout(t);
    }
    if (r.status === 401 || r.status === 403) throw new Error(`O Odoo recusou a chave de API (HTTP ${r.status}).`);
    if (r.status === 404) throw new Error(`Endpoint "${endpoint}" não encontrado no Odoo (HTTP 404).`);
    if (!r.ok) throw new Error(`O Odoo respondeu HTTP ${r.status} em "${endpoint}".`);
    const j = (await r.json().catch(() => null)) as unknown;
    if (!Array.isArray(j)) throw new Error(`A resposta de "${endpoint}" não é uma lista.`);
    return j as Record<string, unknown>[];
  }

  return { chamar, listarRest, cfg: c };
}

/** Países atendidos pela API REST (config odooPaises). */
function paisesRest(v: string): CodigoPais[] {
  const l = v.split(/[\s,;]+/).map((x) => x.trim().toLowerCase()).filter((x): x is CodigoPais => (CODIGOS_PAIS as readonly string[]).includes(x));
  return l.length ? l : ["br"];
}

const nomeDe = (r: Record<string, unknown>, campo: string) => String(r[campo] ?? r.name ?? r.display_name ?? "").trim();
const docDe = (r: Record<string, unknown>, campo: string) => {
  const v = r[campo];
  return v && typeof v === "string" ? v.trim() : null;
};

function dominio(json: string, pais: CodigoPais): unknown[] {
  try {
    return JSON.parse(json.replaceAll("{pais}", pais.toUpperCase()));
  } catch {
    throw new Error("Domínio do Odoo inválido: precisa ser uma lista JSON, ex. [[\"is_company\",\"=\",true]].");
  }
}

export async function testarOdoo(): Promise<{ ok: boolean; mensagem: string }> {
  try {
    const { chamar, listarRest, cfg } = await clienteOdoo();
    if (cfg.odooProtocolo === "rest") {
      const partes: string[] = [];
      for (const [rotulo, ep] of [["indústrias", cfg.odooEndpointIndustria], ["distribuidores", cfg.odooEndpointDistribuidor]] as const) {
        const l = await listarRest(ep, 3, 0);
        const ex = l.map((r) => nomeDe(r, cfg.odooCampoNome)).filter(Boolean).join(", ");
        const campos = l[0] ? Object.keys(l[0]).slice(0, 12).join(", ") : "–";
        partes.push(`${rotulo} (${ep}): ${l.length ? `ok, ex.: ${ex}` : "lista vazia"} · campos: ${campos}`);
      }
      return { ok: true, mensagem: `Conectado à API REST. ${partes.join(" | ")}` };
    }
    const total = await chamar<number>(cfg.odooModelo, "search_count", { domain: dominio(cfg.odooDominioIndustria, "br") });
    return { ok: true, mensagem: `Conectado. ${total} indústria(s) encontradas para o Brasil com o filtro atual.` };
  } catch (e) {
    return { ok: false, mensagem: (e as Error).message };
  }
}

/**
 * Traz do Odoo as indústrias e distribuidores de todos os países e grava no banco local,
 * que é onde o autocomplete público pesquisa (rápido e sem expor o Odoo).
 */
export async function sincronizarOdoo(): Promise<{ total: number; porPais: Record<string, number>; desativados: number }> {
  const { chamar, listarRest, cfg } = await clienteOdoo();
  const porPais: Record<string, number> = {};
  let total = 0;
  const vistos = new Set<string>();

  if (cfg.odooProtocolo === "rest") {
    const POR_PAGINA = 200;
    const paises = paisesRest(cfg.odooPaises);
    for (const [tipo, ep] of [
      [TipoEmpresa.INDUSTRIA, cfg.odooEndpointIndustria],
      [TipoEmpresa.DISTRIBUIDOR, cfg.odooEndpointDistribuidor],
    ] as const) {
      for (let offset = 0, voltas = 0; voltas < 500; voltas++, offset += POR_PAGINA) {
        const lote = await listarRest(ep, POR_PAGINA, offset);
        const validos = lote
          .filter((r) => r.id != null && r.active !== false)
          .map((r) => ({ odooId: Number(r.id), nome: nomeDe(r, cfg.odooCampoNome), doc: docDe(r, cfg.odooCampoDoc) }))
          .filter((r) => Number.isFinite(r.odooId) && r.nome);
        for (const pais of paises) {
          await prisma.$transaction(
            validos.map((r) =>
              prisma.empresa.upsert({
                where: { odooId_tipo_pais: { odooId: r.odooId, tipo, pais } },
                create: { odooId: r.odooId, tipo, pais, nome: r.nome, doc: r.doc, docBusca: normalizarDoc(r.doc), origem: "odoo" },
                update: { nome: r.nome, doc: r.doc, docBusca: normalizarDoc(r.doc), ativo: true },
              }),
            ),
          );
          validos.forEach((r) => vistos.add(`${r.odooId}:${tipo}:${pais}`));
          total += validos.length;
          porPais[pais] = (porPais[pais] ?? 0) + validos.length;
        }
        if (lote.length < POR_PAGINA) break;
      }
    }
    if (total === 0) throw new Error("O Odoo não devolveu nenhuma empresa. Nada foi alterado.");
    // Com a lista real carregada, as empresas de exemplo desses países saem da busca.
    await prisma.empresa.updateMany({ where: { origem: "demo", pais: { in: paises } }, data: { ativo: false } });
  } else for (const pais of CODIGOS_PAIS) {
    for (const [tipo, dom] of [
      [TipoEmpresa.INDUSTRIA, cfg.odooDominioIndustria],
      [TipoEmpresa.DISTRIBUIDOR, cfg.odooDominioDistribuidor],
    ] as const) {
      let offset = 0;
      for (;;) {
        const lote = await chamar<Record<string, unknown>[]>(cfg.odooModelo, "search_read", {
          domain: dominio(dom, pais),
          fields: ["id", cfg.odooCampoNome, cfg.odooCampoDoc],
          limit: 500,
          offset,
          order: "id",
        });
        if (!lote?.length) break;
        for (const r of lote) {
          const odooId = Number(r.id);
          const nome = String(r[cfg.odooCampoNome] ?? "").trim();
          if (!nome) continue;
          const doc = r[cfg.odooCampoDoc] ? String(r[cfg.odooCampoDoc]).trim() : null;
          const docBusca = normalizarDoc(doc);
          await prisma.empresa.upsert({
            where: { odooId_tipo_pais: { odooId, tipo, pais } },
            create: { odooId, tipo, pais, nome, doc, docBusca, origem: "odoo" },
            update: { nome, doc, docBusca, ativo: true },
          });
          vistos.add(`${odooId}:${tipo}:${pais}`);
          total++;
          porPais[pais] = (porPais[pais] ?? 0) + 1;
        }
        if (lote.length < 500) break;
        offset += 500;
      }
    }
  }
  // Desativa o que saiu do Odoo (não apaga: termos antigos continuam apontando para eles).
  const atuais = await prisma.empresa.findMany({ where: { origem: "odoo", ativo: true }, select: { id: true, odooId: true, tipo: true, pais: true } });
  const sairam = atuais.filter((e) => !vistos.has(`${e.odooId}:${e.tipo}:${e.pais}`)).map((e) => e.id);
  if (sairam.length) await prisma.empresa.updateMany({ where: { id: { in: sairam } }, data: { ativo: false } });
  return { total, porPais, desativados: sairam.length };
}

export const normalizarDoc = (v: string | null | undefined) =>
  v ? v.replace(/[^0-9a-zA-Z]/g, "").toUpperCase() || null : null;

export interface EmpresaBusca {
  id: string;
  odooId: number | null;
  nome: string;
  doc: string | null;
}

export async function buscarEmpresas(pais: CodigoPais, tipo: TipoEmpresa, termo: string): Promise<EmpresaBusca[]> {
  const t = termo.trim();
  if (t.length < 2) return [];
  const normal = normalizarDoc(t);
  return prisma.empresa.findMany({
    where: {
      pais,
      tipo,
      ativo: true,
      OR: [
        { nome: { contains: t, mode: "insensitive" } },
        ...(normal && normal.length >= 3 ? [{ docBusca: { contains: normal } }] : []),
      ],
    },
    select: { id: true, odooId: true, nome: true, doc: true },
    orderBy: { nome: "asc" },
    take: 15,
  });
}
