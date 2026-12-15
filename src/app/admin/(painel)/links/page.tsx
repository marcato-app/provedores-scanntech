import { prisma } from "@/lib/db";
import { lerConfigPais } from "@/lib/config";
import { urlApp } from "@/lib/ambiente";
import { CODIGOS_PAIS, PAISES } from "@/lib/paises";
import { Bandeira } from "@/components/Bandeira";
import { Copiar } from "@/components/admin/Copiar";
import { Icone } from "@/components/admin/Icone";
import { Cabecalho, Pilula } from "@/components/admin/Pagina";
import { headers } from "next/headers";

export default async function Links() {
  const h = await headers();
  const base = urlApp() || `${h.get("x-forwarded-proto") ?? "https"}://${h.get("host")}`;
  const [cfgs, contagem] = await Promise.all([
    Promise.all(CODIGOS_PAIS.map((c) => lerConfigPais(c))),
    prisma.termo.groupBy({ by: ["pais"], _count: true, where: { status: "ASSINADO" } }),
  ]);
  const assinados = Object.fromEntries(contagem.map((c) => [c.pais, c._count]));
  return (
    <>
      <Cabecalho
        titulo="Links dos formulários"
        descricao="Cada país tem o seu link. A página do varejo mostra só o país do link, sem opção de trocar. Envie o link certo para cada loja."
      />
      <section className="bloco">
        <ul className="links-paises">
          {CODIGOS_PAIS.map((c, i) => {
            const url = `${base}/${c}`;
            return (
              <li key={c}>
                <Bandeira pais={c} largura={34} />
                <div className="lp-txt">
                  <strong>{PAISES[c].nome}</strong>
                  <a href={url} target="_blank" rel="noreferrer" className="mono">{url}</a>
                </div>
                <span className="lp-num sec">{assinados[c] ?? 0} assinados</span>
                {cfgs[i]!.ativo ? <Pilula tom="verde">No ar</Pilula> : <Pilula tom="vermelho">Desligado</Pilula>}
                <div className="lp-acoes">
                  <Copiar texto={url} />
                  <a className="btn btn-sec btn-p" href={url} target="_blank" rel="noreferrer"><Icone nome="externo" tamanho={14} /> Abrir</a>
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      <p className="sec">Para ligar ou desligar um país, ou mudar os dados da Scanntech local, use Configurações e APIs → Países.</p>
    </>
  );
}
