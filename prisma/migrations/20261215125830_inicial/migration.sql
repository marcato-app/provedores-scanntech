-- CreateEnum
CREATE TYPE "TermoStatus" AS ENUM ('RASCUNHO', 'AGUARDANDO_CODIGO', 'ASSINADO', 'REVOGADO', 'EXPIRADO');

-- CreateEnum
CREATE TYPE "Papel" AS ENUM ('ADMIN', 'LEITOR');

-- CreateEnum
CREATE TYPE "TipoEmpresa" AS ENUM ('INDUSTRIA', 'DISTRIBUIDOR');

-- CreateTable
CREATE TABLE "Termo" (
    "id" UUID NOT NULL,
    "numero" SERIAL NOT NULL,
    "pais" VARCHAR(2) NOT NULL,
    "status" "TermoStatus" NOT NULL DEFAULT 'RASCUNHO',
    "tokenHash" TEXT NOT NULL,
    "razaoSocial" TEXT NOT NULL,
    "docEmpresa" TEXT NOT NULL,
    "cidade" TEXT NOT NULL,
    "estado" TEXT NOT NULL,
    "compartilharEstoque" BOOLEAN NOT NULL,
    "distribuidores" JSONB NOT NULL,
    "industrias" JSONB NOT NULL,
    "signatarioNome" TEXT NOT NULL,
    "signatarioEmail" TEXT NOT NULL,
    "signatarioDoc" TEXT NOT NULL,
    "signatarioCargo" TEXT NOT NULL,
    "signatarioTelefone" TEXT,
    "modeloId" UUID NOT NULL,
    "textoRenderizado" TEXT NOT NULL,
    "textoHash" TEXT NOT NULL,
    "aceiteEm" TIMESTAMP(3),
    "assinadoEm" TIMESTAMP(3),
    "assinaturaIp" TEXT,
    "assinaturaUserAgent" TEXT,
    "assinaturaGeo" JSONB,
    "hashOriginal" TEXT,
    "hashFinal" TEXT,
    "pdfFinal" BYTEA,
    "seladoComCertificado" BOOLEAN NOT NULL DEFAULT false,
    "revogadoEm" TIMESTAMP(3),
    "revogadoPor" TEXT,
    "motivoRevogacao" TEXT,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Termo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CodigoVerificacao" (
    "id" UUID NOT NULL,
    "termoId" UUID NOT NULL,
    "codigoHash" TEXT NOT NULL,
    "destino" TEXT NOT NULL,
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "usadoEm" TIMESTAMP(3),
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CodigoVerificacao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EventoAuditoria" (
    "id" BIGSERIAL NOT NULL,
    "termoId" UUID,
    "tipo" TEXT NOT NULL,
    "ator" TEXT NOT NULL,
    "dados" JSONB NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "hashAnterior" TEXT NOT NULL,
    "hash" TEXT NOT NULL,

    CONSTRAINT "EventoAuditoria_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TermoModelo" (
    "id" UUID NOT NULL,
    "pais" VARCHAR(2) NOT NULL,
    "versao" INTEGER NOT NULL,
    "titulo" TEXT NOT NULL,
    "corpo" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT false,
    "criadoPor" TEXT NOT NULL,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TermoModelo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Empresa" (
    "id" UUID NOT NULL,
    "odooId" INTEGER,
    "tipo" "TipoEmpresa" NOT NULL,
    "pais" VARCHAR(2) NOT NULL,
    "nome" TEXT NOT NULL,
    "doc" TEXT,
    "docBusca" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "origem" TEXT NOT NULL DEFAULT 'odoo',
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Empresa_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Usuario" (
    "email" TEXT NOT NULL,
    "nome" TEXT,
    "papel" "Papel" NOT NULL DEFAULT 'LEITOR',
    "criadoPor" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ultimoAcesso" TIMESTAMP(3),

    CONSTRAINT "Usuario_pkey" PRIMARY KEY ("email")
);

-- CreateTable
CREATE TABLE "Configuracao" (
    "chave" TEXT NOT NULL,
    "valor" TEXT NOT NULL,
    "secreto" BOOLEAN NOT NULL DEFAULT false,
    "atualizadoPor" TEXT,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Configuracao_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "LimiteRequisicao" (
    "chave" TEXT NOT NULL,
    "contagem" INTEGER NOT NULL,
    "janelaAte" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LimiteRequisicao_pkey" PRIMARY KEY ("chave")
);

-- CreateIndex
CREATE UNIQUE INDEX "Termo_numero_key" ON "Termo"("numero");

-- CreateIndex
CREATE UNIQUE INDEX "Termo_hashFinal_key" ON "Termo"("hashFinal");

-- CreateIndex
CREATE INDEX "Termo_pais_status_idx" ON "Termo"("pais", "status");

-- CreateIndex
CREATE INDEX "Termo_docEmpresa_idx" ON "Termo"("docEmpresa");

-- CreateIndex
CREATE INDEX "Termo_signatarioEmail_idx" ON "Termo"("signatarioEmail");

-- CreateIndex
CREATE INDEX "Termo_criadoEm_idx" ON "Termo"("criadoEm");

-- CreateIndex
CREATE INDEX "CodigoVerificacao_termoId_idx" ON "CodigoVerificacao"("termoId");

-- CreateIndex
CREATE UNIQUE INDEX "EventoAuditoria_hash_key" ON "EventoAuditoria"("hash");

-- CreateIndex
CREATE INDEX "EventoAuditoria_termoId_idx" ON "EventoAuditoria"("termoId");

-- CreateIndex
CREATE INDEX "EventoAuditoria_tipo_idx" ON "EventoAuditoria"("tipo");

-- CreateIndex
CREATE INDEX "EventoAuditoria_criadoEm_idx" ON "EventoAuditoria"("criadoEm");

-- CreateIndex
CREATE UNIQUE INDEX "TermoModelo_pais_versao_key" ON "TermoModelo"("pais", "versao");

-- CreateIndex
CREATE INDEX "Empresa_pais_tipo_nome_idx" ON "Empresa"("pais", "tipo", "nome");

-- CreateIndex
CREATE UNIQUE INDEX "Empresa_odooId_tipo_pais_key" ON "Empresa"("odooId", "tipo", "pais");

-- AddForeignKey
ALTER TABLE "Termo" ADD CONSTRAINT "Termo_modeloId_fkey" FOREIGN KEY ("modeloId") REFERENCES "TermoModelo"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CodigoVerificacao" ADD CONSTRAINT "CodigoVerificacao_termoId_fkey" FOREIGN KEY ("termoId") REFERENCES "Termo"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EventoAuditoria" ADD CONSTRAINT "EventoAuditoria_termoId_fkey" FOREIGN KEY ("termoId") REFERENCES "Termo"("id") ON DELETE SET NULL ON UPDATE CASCADE;
