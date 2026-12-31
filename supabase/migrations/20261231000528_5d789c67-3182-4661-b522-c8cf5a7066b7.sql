REVOKE ALL ON FUNCTION public.get_achievement_detail(text,integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_achievement_detail(text,integer) TO service_role;