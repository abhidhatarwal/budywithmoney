ALTER TABLE public.ledger_month_flags
  DROP CONSTRAINT IF EXISTS ledger_month_flags_flag_check;
ALTER TABLE public.ledger_month_flags
  ADD CONSTRAINT ledger_month_flags_flag_check
  CHECK (flag IN ('settled', 'hidden', 'removed'));
