-- Add optional parent group to ledger entries so users can organize entries
-- under a parent ledger like "Bank Accounts" → "HDFC", "ICICI".
ALTER TABLE public.ledger_entries
  ADD COLUMN IF NOT EXISTS group_name TEXT;

CREATE INDEX IF NOT EXISTS idx_ledger_entries_group_name
  ON public.ledger_entries(user_id, ledger_type, group_name);