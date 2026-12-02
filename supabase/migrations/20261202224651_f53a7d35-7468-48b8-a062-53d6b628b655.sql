CREATE TABLE public.user_presence (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_seen_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.user_presence TO anon, authenticated;
GRANT ALL ON public.user_presence TO service_role;
ALTER TABLE public.user_presence ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Presence is publicly readable" ON public.user_presence FOR SELECT USING (true);

CREATE OR REPLACE FUNCTION public.touch_presence()
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RETURN; END IF;
  INSERT INTO public.user_presence (user_id, last_seen_at) VALUES (auth.uid(), now())
  ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()
  WHERE public.user_presence.last_seen_at < now() - interval '60 seconds';
END $$;
REVOKE EXECUTE ON FUNCTION public.touch_presence() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.touch_presence() TO authenticated;