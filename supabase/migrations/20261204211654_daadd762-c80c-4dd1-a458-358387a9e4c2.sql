DO $$
DECLARE
  v_def text;
BEGIN
  v_def := pg_get_functiondef('public.league_void_actor(bigint)'::regprocedure);
  v_def := replace(v_def, 'public.league_void_actor(p_lobby_id bigint)', 'public.league_void_actor_for(p_uid uuid, p_lobby_id bigint)');
  v_def := replace(v_def, 'v_uid uuid := auth.uid();', 'v_uid uuid := p_uid;');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.propose_league_void(bigint,uuid,text)'::regprocedure);
  v_def := replace(v_def, 'public.propose_league_void(p_lobby_id bigint, p_game_id uuid, p_reason text)', 'public.propose_league_void_for(p_uid uuid, p_lobby_id bigint, p_game_id uuid, p_reason text)');
  v_def := replace(v_def, 'v_uid uuid := auth.uid();', 'v_uid uuid := p_uid;');
  v_def := replace(v_def, 'public.league_void_actor(p_lobby_id)', 'public.league_void_actor_for(v_uid, p_lobby_id)');
  EXECUTE v_def;

  v_def := pg_get_functiondef('public.cast_league_void_vote(uuid,text)'::regprocedure);
  v_def := replace(v_def, 'public.cast_league_void_vote(p_proposal_id uuid, p_vote text)', 'public.cast_league_void_vote_for(p_uid uuid, p_proposal_id uuid, p_vote text)');
  v_def := replace(v_def, 'v_uid uuid := auth.uid();', 'v_uid uuid := p_uid;');
  v_def := replace(v_def, 'public.league_void_actor(v_proposal.lobby_id)', 'public.league_void_actor_for(v_uid, v_proposal.lobby_id)');
  EXECUTE v_def;
END $$;

DROP FUNCTION public.propose_league_void(bigint, uuid, text);
DROP FUNCTION public.cast_league_void_vote(uuid, text);
DROP FUNCTION public.league_void_actor(bigint);

REVOKE ALL ON FUNCTION public.league_void_actor_for(uuid, bigint) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.propose_league_void_for(uuid, bigint, uuid, text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.cast_league_void_vote_for(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.league_void_actor_for(uuid, bigint) TO service_role;
GRANT EXECUTE ON FUNCTION public.propose_league_void_for(uuid, bigint, uuid, text) TO service_role;
GRANT EXECUTE ON FUNCTION public.cast_league_void_vote_for(uuid, uuid, text) TO service_role;