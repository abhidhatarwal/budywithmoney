
ALTER TABLE public.custom_ledgers
  ADD COLUMN IF NOT EXISTS hidden boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS synced boolean NOT NULL DEFAULT false;

ALTER TABLE public.ledger_entries
  ADD COLUMN IF NOT EXISTS emi_months integer,
  ADD COLUMN IF NOT EXISTS emi_end_month integer,
  ADD COLUMN IF NOT EXISTS emi_end_year integer;
