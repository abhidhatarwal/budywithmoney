-- Deduplicate existing badges keeping earliest per (user_id, code)
DELETE FROM public.badges b
USING public.badges b2
WHERE b.user_id = b2.user_id
  AND b.code = b2.code
  AND b.created_at > b2.created_at;

-- Enforce uniqueness so AI / system cannot create duplicates
CREATE UNIQUE INDEX IF NOT EXISTS badges_user_code_uniq ON public.badges (user_id, code);