-- Ledger entries for borrowed/lended (across cycles)
CREATE TABLE IF NOT EXISTS public.ledger_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  ledger_type TEXT NOT NULL CHECK (ledger_type IN ('borrowed', 'lended')),
  person_name TEXT NOT NULL,
  amount NUMERIC NOT NULL DEFAULT 0,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  is_settled BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.ledger_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own ledger" ON public.ledger_entries
  FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_ledger_user_type ON public.ledger_entries(user_id, ledger_type);
CREATE INDEX IF NOT EXISTS idx_ledger_date ON public.ledger_entries(date);

CREATE TRIGGER update_ledger_entries_updated_at
  BEFORE UPDATE ON public.ledger_entries
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Ensure unique badge per user per code (defensive — code may already insert duplicates)
DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'badges_user_code_unique'
  ) THEN
    ALTER TABLE public.badges ADD CONSTRAINT badges_user_code_unique UNIQUE (user_id, code);
  END IF;
END $$;