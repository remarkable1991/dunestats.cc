DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.get_achievement_points_ledger(integer)'::regprocedure);
 IF strpos(d,' ), metrics AS (')=0 THEN RAISE EXCEPTION 'AP metrics point not found'; END IF;
 d:=replace(d,' ), metrics AS (',' ), metrics AS MATERIALIZED (');
 d:=replace(d,' ), leader_scores AS (',' ), leader_scores AS MATERIALIZED (');
 EXECUTE d;
END $$;