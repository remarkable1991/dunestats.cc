GRANT INSERT, UPDATE ON public.user_presence TO authenticated;
CREATE POLICY "Users insert own presence" ON public.user_presence FOR INSERT TO authenticated WITH CHECK ((select auth.uid()) = user_id);
CREATE POLICY "Users update own presence" ON public.user_presence FOR UPDATE TO authenticated USING ((select auth.uid()) = user_id) WITH CHECK ((select auth.uid()) = user_id);
ALTER FUNCTION public.touch_presence() SECURITY INVOKER;