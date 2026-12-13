-- Remove duplicates keeping oldest
DELETE FROM public.salary_budget a USING public.salary_budget b
WHERE a.id > b.id AND a.user_id = b.user_id AND a.month = b.month AND a.year = b.year AND lower(a.source) = lower(b.source);

DELETE FROM public.outgoing a USING public.outgoing b
WHERE a.id > b.id AND a.user_id = b.user_id AND a.month = b.month AND a.year = b.year AND lower(a.category) = lower(b.category);

DELETE FROM public.incoming a USING public.incoming b
WHERE a.id > b.id AND a.user_id = b.user_id AND a.month = b.month AND a.year = b.year AND lower(a.source) = lower(b.source);

-- Add unique indexes (case-insensitive)
CREATE UNIQUE INDEX IF NOT EXISTS salary_budget_unique_source_per_month
  ON public.salary_budget (user_id, month, year, lower(source));

CREATE UNIQUE INDEX IF NOT EXISTS outgoing_unique_category_per_month
  ON public.outgoing (user_id, month, year, lower(category));

CREATE UNIQUE INDEX IF NOT EXISTS incoming_unique_source_per_month
  ON public.incoming (user_id, month, year, lower(source));