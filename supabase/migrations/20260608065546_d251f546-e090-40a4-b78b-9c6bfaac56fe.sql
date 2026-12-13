
-- Fix 1: Remove broad profile SELECT exposing PII
DROP POLICY IF EXISTS "Authenticated can search profiles" ON public.profiles;

-- Safe search RPC: returns only non-sensitive fields
CREATE OR REPLACE FUNCTION public.search_profiles(term text)
RETURNS TABLE(user_id uuid, display_name text, username text, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.display_name, p.username, p.avatar_url
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL
    AND length(coalesce(term,'')) >= 2
    AND p.user_id <> auth.uid()
    AND (p.username ILIKE '%'||term||'%' OR p.display_name ILIKE '%'||term||'%')
  LIMIT 20;
$$;

CREATE OR REPLACE FUNCTION public.get_profiles_public(ids uuid[])
RETURNS TABLE(user_id uuid, display_name text, username text, avatar_url text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p.user_id, p.display_name, p.username, p.avatar_url
  FROM public.profiles p
  WHERE auth.uid() IS NOT NULL AND p.user_id = ANY(ids);
$$;

REVOKE ALL ON FUNCTION public.search_profiles(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.get_profiles_public(uuid[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.search_profiles(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_profiles_public(uuid[]) TO authenticated;

-- Fix 2: Restrict friendship status updates to addressee only, and only valid transitions
DROP POLICY IF EXISTS "Either party can update friendship" ON public.friendships;

CREATE POLICY "Addressee can respond to friendship"
ON public.friendships
FOR UPDATE
TO authenticated
USING (auth.uid() = addressee_id)
WITH CHECK (auth.uid() = addressee_id AND status IN ('accepted','blocked','pending'));
