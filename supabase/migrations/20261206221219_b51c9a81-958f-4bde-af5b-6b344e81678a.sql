ALTER TABLE public.lfg_overdue_reports
  ADD COLUMN leader_name text,
  ADD COLUMN points integer CHECK (points IS NULL OR points BETWEEN 0 AND 99),
  ADD COLUMN placement integer CHECK (placement IS NULL OR placement BETWEEN 1 AND 4);