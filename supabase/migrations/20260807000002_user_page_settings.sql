CREATE TABLE IF NOT EXISTS public.user_page_settings (
  user_id uuid primary key,
  enabled_pages jsonb not null default '{"budget": true, "transactions": true, "savings": true, "incoming": true, "outgoing": true}'::jsonb,
  updated_at timestamptz not null default now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.user_page_settings TO authenticated;
GRANT ALL ON public.user_page_settings TO service_role;
ALTER TABLE public.user_page_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own page settings"
  ON public.user_page_settings FOR ALL TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);
