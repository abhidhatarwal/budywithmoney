
CREATE TABLE public.big_spendings (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.big_spendings TO authenticated;
GRANT ALL ON public.big_spendings TO service_role;

ALTER TABLE public.big_spendings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage their own big spendings" ON public.big_spendings
  FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER update_big_spendings_updated_at BEFORE UPDATE ON public.big_spendings
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX big_spendings_user_date_idx ON public.big_spendings(user_id, date DESC);
