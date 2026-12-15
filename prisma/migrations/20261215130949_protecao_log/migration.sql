-- Log de auditoria só aceita inclusão: o banco recusa alterar ou apagar eventos.
CREATE OR REPLACE FUNCTION bloquear_alteracao_log() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'O log de auditoria não pode ser alterado nem apagado (%).', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER evento_auditoria_somente_inclusao
  BEFORE UPDATE OR DELETE ON "EventoAuditoria"
  FOR EACH ROW EXECUTE FUNCTION bloquear_alteracao_log();

CREATE TRIGGER evento_auditoria_sem_truncate
  BEFORE TRUNCATE ON "EventoAuditoria"
  FOR EACH STATEMENT EXECUTE FUNCTION bloquear_alteracao_log();

-- Termo assinado: texto, dados, hashes e PDF ficam congelados. Só a revogação pode mudar a situação.
CREATE OR REPLACE FUNCTION proteger_termo_assinado() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" IN ('ASSINADO', 'REVOGADO') THEN
      RAISE EXCEPTION 'Termo assinado não pode ser apagado.';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" IN ('ASSINADO', 'REVOGADO') THEN
    IF NEW."textoRenderizado" IS DISTINCT FROM OLD."textoRenderizado"
      OR NEW."textoHash" IS DISTINCT FROM OLD."textoHash"
      OR NEW."hashOriginal" IS DISTINCT FROM OLD."hashOriginal"
      OR NEW."hashFinal" IS DISTINCT FROM OLD."hashFinal"
      OR NEW."pdfFinal" IS DISTINCT FROM OLD."pdfFinal"
      OR NEW."razaoSocial" IS DISTINCT FROM OLD."razaoSocial"
      OR NEW."docEmpresa" IS DISTINCT FROM OLD."docEmpresa"
      OR NEW."distribuidores"::text IS DISTINCT FROM OLD."distribuidores"::text
      OR NEW."industrias"::text IS DISTINCT FROM OLD."industrias"::text
      OR NEW."compartilharEstoque" IS DISTINCT FROM OLD."compartilharEstoque"
      OR NEW."signatarioNome" IS DISTINCT FROM OLD."signatarioNome"
      OR NEW."signatarioDoc" IS DISTINCT FROM OLD."signatarioDoc"
      OR NEW."signatarioEmail" IS DISTINCT FROM OLD."signatarioEmail"
      OR NEW."assinadoEm" IS DISTINCT FROM OLD."assinadoEm"
      OR (OLD."status" = 'REVOGADO' AND NEW."status" <> 'REVOGADO')
      OR (OLD."status" = 'ASSINADO' AND NEW."status" NOT IN ('ASSINADO', 'REVOGADO')) THEN
      RAISE EXCEPTION 'Termo assinado não pode ser alterado (só revogado).';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER termo_assinado_protegido
  BEFORE UPDATE OR DELETE ON "Termo"
  FOR EACH ROW EXECUTE FUNCTION proteger_termo_assinado();
