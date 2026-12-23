-- Read-only checks for the live shared-name guard. Run using the database read tool.
SELECT 'public list has MuadDib owners' AS check_name, count(*) = 3 AS passed
FROM public.shared_player_names WHERE name_key = 'muaddib'
UNION ALL SELECT 'watch list read is public, writes service-only',
  has_table_privilege('anon', 'public.shared_player_names', 'SELECT')
  AND NOT has_table_privilege('anon', 'public.shared_player_names', 'INSERT')
  AND NOT has_table_privilege('authenticated', 'public.shared_player_names', 'UPDATE')
UNION ALL SELECT 'lobby result never remaps watched names',
  position('CONTINUE WHEN public.is_shared_player_name(v_name) OR public.is_shared_player_name(v_seat)' in pg_get_functiondef('public.lfg_record_result_identities(bigint,jsonb)'::regprocedure)) > 0
UNION ALL SELECT 'shared-name Discord guard is enabled',
  EXISTS(SELECT 1 FROM pg_trigger WHERE tgname = 'trg_guard_shared_name_discord_link' AND tgenabled = 'O');
