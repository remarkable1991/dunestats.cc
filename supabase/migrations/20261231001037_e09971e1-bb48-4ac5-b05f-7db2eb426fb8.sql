DO $$ DECLARE d text; old text := $old$'players', (SELECT count(DISTINCT r.key) FROM private.achievement_results(v_scope) r),$old$;
BEGIN
 d:=pg_get_functiondef('public.get_achievement_detail(text,integer)'::regprocedure);
 IF strpos(d,old)=0 THEN RAISE EXCEPTION 'Achievement population expression not found'; END IF;
 d:=replace(d,old,$new$'players', (SELECT count(*) FROM (SELECT r.key FROM private.achievement_results(v_scope) r UNION SELECT s.key FROM s) population),$new$);
 EXECUTE d;
END $$;