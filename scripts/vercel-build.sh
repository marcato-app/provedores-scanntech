#!/bin/sh
# Build na Vercel: cria/atualiza as tabelas, garante os textos do termo e monta o site.
set -e
if [ -z "$DATABASE_URL" ]; then
  echo "DATABASE_URL não definido: conecte um banco Postgres ao projeto (Storage → Neon)." >&2
  exit 1
fi
# Migrações usam conexão direta (sem pooler), quando o provedor oferece.
DIRETO="${DATABASE_URL_UNPOOLED:-${POSTGRES_URL_NON_POOLING:-$DATABASE_URL}}"
npx prisma generate
DATABASE_URL="$DIRETO" npx prisma migrate deploy
DATABASE_URL="$DIRETO" npx tsx prisma/seed.ts
npx next build
