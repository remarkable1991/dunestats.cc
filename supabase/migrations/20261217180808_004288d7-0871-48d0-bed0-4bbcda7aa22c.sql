CREATE TABLE public.account_merges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kept_user_id uuid NOT NULL,
  closed_user_id uuid NOT NULL,
  closed_username text,
  closed_email text,
  closed_providers text[] NOT NULL DEFAULT '{}',
  moved jsonb NOT NULL DEFAULT '{}'::jsonb,
  login_closed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX account_merges_kept_idx ON public.account_merges (kept_user_id);
CREATE INDEX account_merges_closed_idx ON public.account_merges (closed_user_id);
GRANT SELECT ON public.account_merges TO authenticated;
GRANT ALL ON public.account_merges TO service_role;
ALTER TABLE public.account_merges ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Main admins can view account merges" ON public.account_merges
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'));

-- An uploader's account being merged is not a match edit: keep it out of the match history.
CREATE OR REPLACE FUNCTION public.log_match_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  v_uid uuid := auth.uid();
  v_game_id uuid;
  v_entity text;
  v_label text;
  v_action text;
  v_changes jsonb := '{}'::jsonb;
  v_old jsonb;
  v_new jsonb;
  k text;
  v_source text;
  v_skip text[] := ARRAY['id','created_at','updated_at','game_id'];
BEGIN
  IF TG_OP = 'UPDATE' AND TG_TABLE_NAME = 'games' AND current_setting('app.account_merge', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF TG_TABLE_NAME = 'games' THEN
    v_entity := 'game';
    v_game_id := COALESCE(NEW.id, OLD.id);
    v_label := NULL;
  ELSE
    v_entity := 'player';
    v_game_id := COALESCE(NEW.game_id, OLD.game_id);
    v_label := COALESCE(NEW.player_name, OLD.player_name);
  END IF;

  IF TG_OP = 'INSERT' THEN
    v_action := CASE WHEN v_entity = 'game' THEN 'created' ELSE 'player_added' END;
    IF v_entity = 'game' THEN
      v_changes := jsonb_build_object('source', to_jsonb(NEW.source));
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    v_action := 'player_removed';
  ELSE
    v_action := 'updated';
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    FOR k IN SELECT jsonb_object_keys(v_new) LOOP
      IF k = ANY(v_skip) THEN CONTINUE; END IF;
      IF (v_old -> k) IS DISTINCT FROM (v_new -> k) THEN
        v_changes := v_changes || jsonb_build_object(k, jsonb_build_object('from', v_old -> k, 'to', v_new -> k));
      END IF;
    END LOOP;
    IF v_changes = '{}'::jsonb THEN
      RETURN COALESCE(NEW, OLD);
    END IF;
  END IF;

  IF v_uid IS NULL THEN
    v_source := 'system';
  ELSIF TG_OP = 'INSERT' THEN
    v_source := 'upload';
  ELSE
    v_source := 'manual';
  END IF;

  INSERT INTO public.match_audit_log (game_id, actor_user_id, actor_name, source, action, entity, entity_label, changes)
  VALUES (v_game_id, v_uid, public.match_actor_name(v_uid), v_source, v_action, v_entity, v_label, v_changes);

  RETURN COALESCE(NEW, OLD);
EXCEPTION WHEN OTHERS THEN
  RETURN COALESCE(NEW, OLD);
END;
$function$;

-- Why a self-service merge of p_close into p_keep cannot go ahead, or NULL when it can.
CREATE OR REPLACE FUNCTION public.account_merge_blocker(p_keep uuid, p_close uuid)
 RETURNS text
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed'; END IF;
  IF p_keep IS NULL OR p_close IS NULL OR p_keep = p_close THEN RETURN 'Two different accounts are needed to merge.'; END IF;
  IF (SELECT count(*) FROM profiles WHERE id IN (p_keep, p_close)) <> 2 THEN RETURN 'One of these accounts no longer exists.'; END IF;
  IF EXISTS (SELECT 1 FROM user_roles WHERE user_id = p_close AND role <> 'user') THEN
    RETURN 'The account that would be closed has staff permissions. Keep that account instead.';
  END IF;
  IF EXISTS (SELECT 1 FROM player_ratings WHERE claimed_by IN (p_keep, p_close) AND player_key IN ('s4ngluten','sangluten'))
     OR EXISTS (SELECT 1 FROM player_discord_map WHERE claimed_by IN (p_keep, p_close) AND player_key IN ('s4ngluten','sangluten')) THEN
    RETURN 'This account needs an admin to merge it.';
  END IF;
  IF EXISTS (SELECT 1 FROM tournament_registrations s JOIN tournament_registrations t USING (tournament_num) WHERE s.user_id = p_close AND t.user_id = p_keep) THEN
    RETURN 'Both accounts are registered for the same tournament. Ask an admin to sort out the registrations first.';
  END IF;
  RETURN NULL;
END $function$;

-- Moves everything a player owns from p_close to p_keep. The caller has already proven
-- ownership of both accounts; the sign-in itself is closed separately afterwards.
CREATE OR REPLACE FUNCTION public.merge_user_accounts(p_keep uuid, p_close uuid, p_closed_email text, p_closed_providers text[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
  v_blocker text;
  k profiles; c profiles;
  v_claims integer; v_sp integer; v_maps integer; v_regs integer; v_lobbies integer; v_games integer;
  v_moved jsonb;
BEGIN
  IF auth.role() IS DISTINCT FROM 'service_role' THEN RAISE EXCEPTION 'Not allowed'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('player-account-consolidation'));
  PERFORM id FROM profiles WHERE id IN (p_keep, p_close) ORDER BY id FOR UPDATE;
  v_blocker := public.account_merge_blocker(p_keep, p_close);
  IF v_blocker IS NOT NULL THEN RAISE EXCEPTION '%', v_blocker; END IF;
  SELECT * INTO k FROM profiles WHERE id = p_keep;
  SELECT * INTO c FROM profiles WHERE id = p_close;

  UPDATE profiles SET
    has_used_reset = k.has_used_reset OR c.has_used_reset,
    referred_by_player_key = COALESCE(k.referred_by_player_key, c.referred_by_player_key),
    referral_phase1_paid = k.referral_phase1_paid OR c.referral_phase1_paid,
    referral_phase2_paid = k.referral_phase2_paid OR c.referral_phase2_paid,
    pending_signup_sp = GREATEST(k.pending_signup_sp, c.pending_signup_sp),
    last_sp_checkin_at = GREATEST(k.last_sp_checkin_at, c.last_sp_checkin_at),
    updated_at = now()
  WHERE id = p_keep;
  UPDATE profiles SET pending_signup_sp = 0 WHERE id = p_close;

  UPDATE player_ratings SET claimed_by = p_keep WHERE claimed_by = p_close;
  GET DIAGNOSTICS v_claims = ROW_COUNT;
  UPDATE player_sp SET claimed_by = p_keep, is_claimed = true, updated_at = now() WHERE claimed_by = p_close;
  GET DIAGNOSTICS v_sp = ROW_COUNT;
  UPDATE player_discord_map SET claimed_by = p_keep, updated_at = now() WHERE claimed_by = p_close;
  GET DIAGNOSTICS v_maps = ROW_COUNT;
  UPDATE tournament_registrations SET user_id = p_keep, updated_at = now() WHERE user_id = p_close;
  GET DIAGNOSTICS v_regs = ROW_COUNT;
  UPDATE sp_events SET user_id = p_keep WHERE user_id = p_close;

  UPDATE active_async_matches SET
    web_host_id = CASE WHEN web_host_id = p_close THEN p_keep ELSE web_host_id END,
    web_player_ids = array_replace(web_player_ids, p_close, p_keep)
  WHERE (web_host_id = p_close OR p_close = ANY(COALESCE(web_player_ids, '{}'::uuid[])))
    AND NOT (p_keep = ANY(COALESCE(web_player_ids, '{}'::uuid[])));
  GET DIAGNOSTICS v_lobbies = ROW_COUNT;

  PERFORM set_config('app.account_merge', '1', true);
  UPDATE games SET created_by = p_keep WHERE created_by = p_close;
  GET DIAGNOSTICS v_games = ROW_COUNT;
  PERFORM set_config('app.account_merge', '', true);

  UPDATE league_void_votes v SET user_id = p_keep WHERE v.user_id = p_close
    AND NOT EXISTS (SELECT 1 FROM league_void_votes o WHERE o.proposal_id = v.proposal_id AND o.user_id = p_keep);
  UPDATE survey_responses s SET user_id = p_keep WHERE s.user_id = p_close
    AND NOT EXISTS (SELECT 1 FROM survey_responses o WHERE o.category_id = s.category_id AND o.user_id = p_keep);
  UPDATE user_dismissed_notifications d SET user_id = p_keep WHERE d.user_id = p_close
    AND NOT EXISTS (SELECT 1 FROM user_dismissed_notifications o WHERE o.user_id = p_keep
      AND o.notification_type = d.notification_type AND o.reference_id IS NOT DISTINCT FROM d.reference_id);
  DELETE FROM matchmaking_queue WHERE user_id = p_close;
  UPDATE donations SET user_id = p_keep WHERE user_id = p_close;
  UPDATE match_reports SET reporter_user_id = p_keep WHERE reporter_user_id = p_close;
  UPDATE lfg_overdue_reports SET submitted_by = p_keep WHERE submitted_by = p_close;
  UPDATE lfg_result_reviews SET submitted_by = p_keep WHERE submitted_by = p_close;
  UPDATE tournament_pending_matches SET submitted_by = p_keep WHERE submitted_by = p_close;
  UPDATE tournament_table_screenshots SET created_by = p_keep WHERE created_by = p_close;

  v_moved := jsonb_build_object('claimed_rows', v_claims, 'sp_rows', v_sp, 'discord_links', v_maps,
    'registrations', v_regs, 'lobbies', v_lobbies, 'uploads', v_games);
  INSERT INTO account_merges (kept_user_id, closed_user_id, closed_username, closed_email, closed_providers, moved)
  VALUES (p_keep, p_close, c.username, p_closed_email, COALESCE(p_closed_providers, '{}'::text[]), v_moved);
  RETURN jsonb_build_object('ok', true) || v_moved;
END $function$;

REVOKE ALL ON FUNCTION public.account_merge_blocker(uuid, uuid) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.merge_user_accounts(uuid, uuid, text, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_merge_blocker(uuid, uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.merge_user_accounts(uuid, uuid, text, text[]) TO service_role;