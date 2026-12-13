-- Badges earned by users (AI-issued + system)
CREATE TABLE public.badges (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID NOT NULL,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  icon TEXT,
  awarded_by TEXT NOT NULL DEFAULT 'system',
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  UNIQUE (user_id, code)
);

ALTER TABLE public.badges ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own badges"
ON public.badges
FOR ALL
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- Add metadata columns for permanent defaults & sub-lists & transaction linkage
ALTER TABLE public.incoming
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'standard',
  ADD COLUMN IF NOT EXISTS people JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE public.outgoing
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'standard';

ALTER TABLE public.salary_budget
  ADD COLUMN IF NOT EXISTS is_default BOOLEAN NOT NULL DEFAULT false;

-- Track where a transaction deducted from / paid to so we can reverse on edit/delete
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS deduct_from_id UUID,
  ADD COLUMN IF NOT EXISTS deduct_from_name TEXT,
  ADD COLUMN IF NOT EXISTS to_be_paid_id UUID,
  ADD COLUMN IF NOT EXISTS to_be_paid_name TEXT;
