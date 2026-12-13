REVOKE EXECUTE ON FUNCTION public.get_profiles_public(uuid[]) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.touch_profile_activity() FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_profiles_public(uuid[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.touch_profile_activity() TO authenticated, service_role;