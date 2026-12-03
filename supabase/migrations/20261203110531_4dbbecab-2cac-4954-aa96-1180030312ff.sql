CREATE TABLE public.lfg_overdue_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lobby_id bigint NOT NULL REFERENCES public.active_async_matches(id) ON DELETE CASCADE,
  player_name text NOT NULL,
  action text NOT NULL CHECK (action IN ('not_played','history')),
  image_path text,
  submitted_by uuid,
  submitted_by_name text,
  on_behalf boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX lfg_overdue_reports_lobby_idx ON public.lfg_overdue_reports(lobby_id);
GRANT SELECT ON public.lfg_overdue_reports TO anon, authenticated;
GRANT ALL ON public.lfg_overdue_reports TO service_role;
ALTER TABLE public.lfg_overdue_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can view overdue reports" ON public.lfg_overdue_reports FOR SELECT USING (true);