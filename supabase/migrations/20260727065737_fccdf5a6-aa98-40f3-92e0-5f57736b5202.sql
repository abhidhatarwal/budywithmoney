
ALTER TABLE public.transactions
  ADD COLUMN IF NOT EXISTS is_unsettled boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS raw_share_text text;
CREATE INDEX IF NOT EXISTS transactions_unsettled_idx
  ON public.transactions(user_id, is_unsettled) WHERE is_unsettled = true;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS last_active_at timestamptz NOT NULL DEFAULT now();

DROP FUNCTION IF EXISTS public.get_profiles_public(uuid[]);
CREATE FUNCTION public.get_profiles_public(ids uuid[])
RETURNS TABLE(user_id uuid, display_name text, username text, avatar_url text, last_active_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.display_name, p.username, p.avatar_url, p.last_active_at
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL AND p.user_id = ANY(ids);
$$;

CREATE OR REPLACE FUNCTION public.touch_profile_activity()
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.profiles SET last_active_at = now() WHERE user_id = auth.uid();
$$;
GRANT EXECUTE ON FUNCTION public.touch_profile_activity() TO authenticated;

CREATE TABLE IF NOT EXISTS public.big_spending_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL,
  color text,
  icon text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, name)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.big_spending_categories TO authenticated;
GRANT ALL ON public.big_spending_categories TO service_role;

ALTER TABLE public.big_spending_categories ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own big_spending_categories"
  ON public.big_spending_categories FOR ALL
  TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS big_spending_categories_updated_at ON public.big_spending_categories;
CREATE TRIGGER big_spending_categories_updated_at
  BEFORE UPDATE ON public.big_spending_categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
