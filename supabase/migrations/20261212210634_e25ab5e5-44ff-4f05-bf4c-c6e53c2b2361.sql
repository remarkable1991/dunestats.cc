CREATE OR REPLACE FUNCTION public.lfg_league_format_at_start()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_p public.league_presets;
  v_at timestamptz;
BEGIN
  IF COALESCE(NEW.is_league, false)
     AND COALESCE(NEW.league_status, '') <> 'casual'
     AND NEW.status = 'started'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'started') THEN
    v_at := COALESCE(NEW.started_at, now());
    SELECT * INTO v_p FROM public.league_presets
     WHERE start_date <= v_at AND end_date > v_at
     ORDER BY start_date DESC, id DESC LIMIT 1;
    IF FOUND THEN
      NEW.board_type := v_p.board_type;
      NEW.expansions := COALESCE(v_p.expansions, '{}'::text[]);
      NEW.modules := COALESCE(v_p.modules, '{}'::text[]);
    END IF;
  END IF;
  RETURN NEW;
END $function$;

REVOKE ALL ON FUNCTION public.lfg_league_format_at_start() FROM PUBLIC, anon, authenticated;

-- Name sorts after trg_active_async_matches_started_at so started_at is already set.
DROP TRIGGER IF EXISTS trg_lfg_league_format_at_start ON public.active_async_matches;
CREATE TRIGGER trg_lfg_league_format_at_start
BEFORE INSERT OR UPDATE ON public.active_async_matches
FOR EACH ROW EXECUTE FUNCTION public.lfg_league_format_at_start();