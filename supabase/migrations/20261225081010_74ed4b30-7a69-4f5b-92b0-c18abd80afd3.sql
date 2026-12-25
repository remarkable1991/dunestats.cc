DO $$ DECLARE d text; old text; BEGIN
 d:=pg_get_functiondef('public.get_achievement_points_ledger(integer)'::regprocedure);
 old:=$remove$    WHEN regexp_replace(t.id,'_season$','') IN ('base_play','ix_play','upr_play','base_win','ix_win','upr_win') THEN
     (SELECT count(*) FROM leader_counts lc WHERE lc.key=m.key
       AND lc.leader_name IN (SELECT jsonb_array_elements_text(t.tier->'missing_items'))
       AND CASE WHEN t.id LIKE '%_win%' THEN lc.won ELSE lc.played END >= split_part(t.tier->>'req',' ',1)::integer
     ) >= (t.tier->>'target')::integer
$remove$;
 IF strpos(d,old)=0 THEN RAISE EXCEPTION 'Redundant AP branch not found'; END IF;
 d:=replace(d,old,'');
 d:=replace(d,'FROM leader_counts lc JOIN template t ON t.id ~ ''^(base|ix|upr)_(play|win)'' AND lc.leader_name IN (SELECT jsonb_array_elements_text(t.tier->''missing_items''))',
 'FROM leader_counts lc JOIN (SELECT id,tier,jsonb_array_elements_text(tier->''missing_items'') AS leader FROM template WHERE id ~ ''^(base|ix|upr)_(play|win)'') t ON lc.leader_name=t.leader');
 EXECUTE d;
END $$;
ALTER FUNCTION public.get_achievement_points_ledger(integer) SET jit=off;