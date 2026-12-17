-- Restrict anonymous/authenticated reads to the documented public singleton.
-- No row, grant, role or write policy changes.
DO $trust_policy$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public' AND tablename = 'trust_pages'
      AND policyname = 'Anyone can read trust pages' AND cmd = 'SELECT'
      AND roles = ARRAY['anon', 'authenticated']::name[]
      AND qual IN ('true', '(slug = ''trust''::text)')
  ) THEN
    RAISE EXCEPTION 'Unexpected trust_pages read policy; reconcile manually';
  END IF;
  ALTER POLICY "Anyone can read trust pages" ON public.trust_pages
    USING (slug = 'trust');
END
$trust_policy$;
