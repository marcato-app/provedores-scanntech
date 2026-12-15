import { PrismaClient, TipoEmpresa } from "@prisma/client";
import fs from "node:fs";
import path from "node:path";

const prisma = new PrismaClient();
const PAISES = ["br", "mx", "co", "uy", "ar", "pe", "cl"] as const;

async function main() {
  // Modelos de termo: só cria a versão 1 se o país ainda não tiver nenhum.
  const br = fs.readFileSync(path.join(__dirname, "modelos/br.md"), "utf8");
  const es = fs.readFileSync(path.join(__dirname, "modelos/es.md"), "utf8");
  for (const pais of PAISES) {
    const existe = await prisma.termoModelo.count({ where: { pais } });
    if (existe) continue;
    await prisma.termoModelo.create({
      data: {
        pais,
        versao: 1,
        titulo: pais === "br" ? "Autorização para compartilhamento de dados (Clicksign)" : "Autorización para compartir datos (BORRADOR)",
        corpo: pais === "br" ? br : es,
        ativo: true,
        criadoPor: "seed",
      },
    });
    console.log(`modelo ${pais} v1 criado`);
  }

  // Empresas de exemplo para testar o autocomplete sem o Odoo (origem "demo").
  if (process.env.SEED_DEMO === "true" || process.env.APP_ENV === "teste") {
    const demo: [string, TipoEmpresa, string, string | null][] = [
      ["br", TipoEmpresa.INDUSTRIA, "M.DIAS BRANCO S.A.", "07.206.816/0042-93"],
      ["br", TipoEmpresa.INDUSTRIA, "SUZANO S.A.", "16.404.287/0001-55"],
      ["br", TipoEmpresa.INDUSTRIA, "MONDELEZ BRASIL LTDA", "33.033.028/0001-84"],
      ["br", TipoEmpresa.INDUSTRIA, "AMBEV S.A.", "07.526.557/0001-00"],
      ["br", TipoEmpresa.INDUSTRIA, "NESTLÉ BRASIL LTDA", "60.409.075/0001-52"],
      ["br", TipoEmpresa.DISTRIBUIDOR, "PEGORARO DEYCON COMERCIO E DISTRIBUICAO LTDA", "83.431.130/0003-78"],
      ["br", TipoEmpresa.DISTRIBUIDOR, "SMART DISTRIBUIDORA", null],
      ["mx", TipoEmpresa.INDUSTRIA, "BIMBO S.A. DE C.V.", "BIM011108DJ5"],
      ["mx", TipoEmpresa.DISTRIBUIDOR, "DISTRIBUIDORA DEMO MX", null],
      ["co", TipoEmpresa.INDUSTRIA, "INDUSTRIA DEMO CO", "900123456-7"],
      ["uy", TipoEmpresa.INDUSTRIA, "INDUSTRIA DEMO UY", null],
      ["ar", TipoEmpresa.INDUSTRIA, "INDUSTRIA DEMO AR", null],
      ["pe", TipoEmpresa.INDUSTRIA, "INDUSTRIA DEMO PE", null],
      ["cl", TipoEmpresa.INDUSTRIA, "INDUSTRIA DEMO CL", null],
    ];
    let odooId = 900000;
    for (const [pais, tipo, nome, doc] of demo) {
      odooId++;
      await prisma.empresa.upsert({
        where: { odooId_tipo_pais: { odooId, tipo, pais } },
        create: { odooId, tipo, pais, nome, doc, docBusca: doc ? doc.replace(/[^0-9a-zA-Z]/g, "").toUpperCase() : null, origem: "demo" },
        update: {},
      });
    }
    console.log(`${demo.length} empresas de exemplo`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
