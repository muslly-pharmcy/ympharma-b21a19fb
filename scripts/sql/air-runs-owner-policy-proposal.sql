-- PROPOSAL: not a production migration. Apply in a disposable test DB first.
ALTER POLICY air_runs_read_org ON public.air_runs
USING (
  actor_user_id = (SELECT auth.uid())
  AND EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_runs.organization_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
  )
);
