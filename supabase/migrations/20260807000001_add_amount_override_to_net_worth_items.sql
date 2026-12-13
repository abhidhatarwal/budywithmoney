ALTER TABLE public.net_worth_items ADD COLUMN IF NOT EXISTS amount_override boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.net_worth_items.amount_override IS 'When true, the stored amount is a user-entered value overriding the auto-tracked app value';
