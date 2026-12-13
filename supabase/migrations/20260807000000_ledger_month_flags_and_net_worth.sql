-- Per-month ledger flags (settled / hidden), synced across devices
CREATE TABLE IF NOT EXISTS public.ledger_month_flags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  ledger_id uuid not null,
  year integer not null,
  month integer not null,
  flag text not null check (flag in ('settled','hidden')),
  value boolean not null default true,
  created_at timestamptz not null default now(),
  unique (user_id, ledger_id, year, month, flag)
);
CREATE INDEX IF NOT EXISTS idx_ledger_month_flags_user ON public.ledger_month_flags (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.ledger_month_flags TO authenticated;
GRANT ALL ON public.ledger_month_flags TO service_role;
ALTER TABLE public.ledger_month_flags ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own ledger month flags"
  ON public.ledger_month_flags FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Net Worth: user-selected assets & liabilities (app-derived + manual)
CREATE TABLE IF NOT EXISTS public.net_worth_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  kind text not null check (kind in ('asset','liability')),
  source text not null default 'manual' check (source in ('app','manual')),
  item_key text,
  label text not null,
  amount numeric not null default 0,
  included boolean not null default true,
  created_at timestamptz not null default now()
);
CREATE INDEX IF NOT EXISTS idx_net_worth_items_user ON public.net_worth_items (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.net_worth_items TO authenticated;
GRANT ALL ON public.net_worth_items TO service_role;
ALTER TABLE public.net_worth_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own net worth items"
  ON public.net_worth_items FOR ALL TO authenticated
  USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
