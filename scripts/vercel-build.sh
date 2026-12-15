#!/bin/sh
# Build na Vercel: cria/atualiza as tabelas, garante os textos do termo e monta o site.
set -e
eval "$(node scripts/banco-env.mjs)"
if [ -z "$DATABASE_URL" ]; then
  echo "" >&2
  echo "Nenhum banco encontrado. Na Vercel: Storage → Create Database → Neon → Connect Project," >&2
  echo "depois Deployments → Redeploy." >&2
  exit 1
fi
echo "Banco encontrado (variável $BANCO_ORIGEM)."
npx prisma generate
DATABASE_URL="$DATABASE_URL_DIRETO" npx prisma migrate deploy
DATABASE_URL="$DATABASE_URL_DIRETO" npx tsx prisma/seed.ts
npx next build
