-- Reconcile databases where the original question review migration was
-- recorded as applied but approval_status is absent from the table.
ALTER TABLE question_bank.question_versions
  ADD COLUMN IF NOT EXISTS approval_status VARCHAR(30) NOT NULL DEFAULT 'PENDING';
