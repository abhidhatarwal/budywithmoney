-- Custom ledgers: allow users to create unlimited named ledgers on Incoming/Outgoing
CREATE TABLE IF NOT EXISTS public.custom_ledgers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  side text NOT NULL CHECK (side IN ('in','out')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.custom_ledgers ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own custom ledgers"
ON public.custom_ledgers FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Link ledger_entries to a custom ledger when applicable
ALTER TABLE public.ledger_entries
  ADD COLUMN IF NOT EXISTS custom_ledger_id uuid;

CREATE INDEX IF NOT EXISTS idx_ledger_entries_custom_ledger
  ON public.ledger_entries(custom_ledger_id);
