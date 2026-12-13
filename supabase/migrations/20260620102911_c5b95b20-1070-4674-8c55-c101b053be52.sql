
CREATE TABLE public.ledger_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  ledger_entry_id uuid NOT NULL REFERENCES public.ledger_entries(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('add','withdraw')),
  amount numeric NOT NULL,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.ledger_adjustments TO authenticated;
GRANT ALL ON public.ledger_adjustments TO service_role;
ALTER TABLE public.ledger_adjustments ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own ledger adjustments" ON public.ledger_adjustments
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE INDEX ledger_adjustments_entry_idx ON public.ledger_adjustments(ledger_entry_id, created_at DESC);
