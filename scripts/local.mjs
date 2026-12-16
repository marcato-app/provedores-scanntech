// Roda o sistema no próprio computador (http://localhost:3000) em modo de teste.
// Uso: npm run local
// Precisa só do Node.js e de um PostgreSQL ligado (ex.: Postgres.app no Mac).
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import readline from "node:readline/promises";

process.chdir(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
const rodar = (cmd, extra = {}) => execSync(cmd, { stdio: "inherit", env: { ...process.env, ...extra } });
const passo = (t) => console.log(`\n\x1b[34m▶ ${t}\x1b[0m`);

// 1. Arquivo de configuração local (só na primeira vez)
if (!fs.existsSync(".env")) {
  let usuario = os.userInfo().username;
  // Windows: o instalador do PostgreSQL cria o usuário "postgres" com a senha escolhida na instalação
  if (process.platform === "win32") {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const senha = await rl.question("Senha do PostgreSQL (a que você definiu ao instalar): ");
    rl.close();
    usuario = `postgres:${encodeURIComponent(senha.trim())}`;
  }
  fs.writeFileSync(
    ".env",
    [
      "# Gerado por npm run local (só para testes no computador)",
      `DATABASE_URL="postgresql://${usuario}@localhost:5432/termos"`,
      'APP_URL="http://localhost:3000"',
      "APP_ENV=teste",
      'MAIL_OUTBOX_DIR="./mail-outbox"',
      "",
    ].join("\n"),
  );
  passo("Arquivo .env criado");
}
const env = Object.fromEntries(
  fs.readFileSync(".env", "utf8").split(/\r?\n/).filter((l) => /^\w+=/.test(l)).map((l) => {
    const i = l.indexOf("=");
    return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")];
  }),
);

// 2. Dependências
if (!fs.existsSync("node_modules")) {
  passo("Instalando dependências (só na primeira vez, leva alguns minutos)");
  rodar("npm ci");
}
rodar("npx prisma generate");

// 3. Banco de dados: cria o banco "termos" se ainda não existir e aplica as tabelas
passo("Preparando o banco de dados");
try {
  rodar("npx prisma migrate deploy");
} catch {
  const url = new URL(env.DATABASE_URL);
  const nome = url.pathname.slice(1);
  url.pathname = "/postgres";
  console.log(`Criando o banco "${nome}"…`);
  execSync(`npx prisma db execute --url "${url}" --stdin`, { input: `CREATE DATABASE "${nome}";`, stdio: ["pipe", "inherit", "inherit"] });
  rodar("npx prisma migrate deploy");
}
rodar("npx tsx prisma/seed.ts", { SEED_DEMO: "true" });

// 4. Site
passo("Pronto! Abra http://localhost:3000/br (formulário) ou http://localhost:3000/admin (painel). Para parar: Ctrl+C");
rodar("npx next dev -p 3000");
