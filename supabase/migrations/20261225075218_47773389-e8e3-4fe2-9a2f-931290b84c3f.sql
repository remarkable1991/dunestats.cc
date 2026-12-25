DO $$ DECLARE d text; BEGIN
 d:=pg_get_functiondef('public.get_achievement_points_ledger(integer)'::regprocedure);
 IF strpos(d,' ), scores AS (')=0 THEN RAISE EXCEPTION 'AP scoring insertion point not found'; END IF;
 d:=replace(d,' ), scores AS (',' ), leader_scores AS ('||chr(10)||
 '  SELECT key,sum(reward)::bigint AS total FROM ('||chr(10)||
 '   SELECT lc.key,t.id,t.tier,count(*) AS n,(t.tier->>''target'')::integer AS target,(t.tier->>''sp_reward'')::bigint AS reward'||chr(10)||
 '   FROM leader_counts lc JOIN template t ON t.id ~ ''^(base|ix|upr)_(play|win)'' AND lc.leader_name IN (SELECT jsonb_array_elements_text(t.tier->''missing_items''))'||chr(10)||
 '   AND CASE WHEN t.id LIKE ''%_win%'' THEN lc.won ELSE lc.played END >= split_part(t.tier->>''req'','' '',1)::integer'||chr(10)||
 '   GROUP BY lc.key,t.id,t.tier'||chr(10)||
 '  ) q WHERE n>=target GROUP BY key'||chr(10)||
 ' ), scores AS (');
 d:=replace(d,'FROM metrics m CROSS JOIN template t GROUP BY m.key','FROM metrics m CROSS JOIN template t WHERE t.id !~ ''^(base|ix|upr)_(play|win)'' GROUP BY m.key');
 d:=replace(d,'SELECT key,total FROM scores WHERE total>0 ORDER BY key','SELECT s.key,s.total+COALESCE(l.total,0) FROM scores s LEFT JOIN leader_scores l ON l.key=s.key WHERE s.total+COALESCE(l.total,0)>0 ORDER BY s.key');
 EXECUTE d;
END $$;