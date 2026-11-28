-- Immutability guards (B2 · Sprint 1 ticket 1.3 + Sprint 4 ticket 4.1):
-- UPDATE/DELETE on AuditEntry and LedgerEntry raise even for the table/DB
-- owner role. The ledger is append-only (ADR-0003).

CREATE OR REPLACE FUNCTION forbid_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'table % is append-only: % is not allowed', TG_TABLE_NAME, TG_OP
    USING ERRCODE = '42501';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_entries_immutable
  BEFORE UPDATE OR DELETE ON "AuditEntry"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

CREATE TRIGGER ledger_entries_immutable
  BEFORE UPDATE OR DELETE ON "LedgerEntry"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Receipt numbering singleton for ledger entries.
INSERT INTO "ReceiptSequence" (id, "nextValue")
VALUES ('singleton', 1)
ON CONFLICT (id) DO NOTHING;
