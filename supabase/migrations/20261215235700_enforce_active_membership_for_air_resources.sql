BEGIN;

-- Restrictive policies compose with, but cannot broaden, the existing policies.
-- Keep existing per-action role checks and service access unchanged.
DO $air_scope$
BEGIN
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.relrowsecurity
        AND c.relname IN ('air_policies', 'air_evaluations', 'air_memory_layers', 'air_budgets', 'air_capabilities', 'air_kernel_calls')) <> 6 THEN
    RAISE EXCEPTION 'Unexpected AIR RLS baseline; no changes applied';
  END IF;
END;
$air_scope$;

CREATE POLICY air_policies_require_active_member ON public.air_policies
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_policies.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_policies.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

CREATE POLICY air_evaluations_require_active_member ON public.air_evaluations
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_evaluations.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_evaluations.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

CREATE POLICY air_memory_layers_require_active_member ON public.air_memory_layers
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_memory_layers.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_memory_layers.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

CREATE POLICY air_budgets_require_active_member ON public.air_budgets
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_budgets.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_budgets.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

CREATE POLICY air_capabilities_require_active_member ON public.air_capabilities
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_capabilities.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_capabilities.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

CREATE POLICY air_kernel_calls_require_active_member ON public.air_kernel_calls
  AS RESTRICTIVE FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_kernel_calls.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_kernel_calls.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ));

COMMIT;
