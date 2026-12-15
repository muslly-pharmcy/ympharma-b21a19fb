BEGIN;

-- Fail closed if the expected policies or table shape have drifted.
DO $hitl_scope$
DECLARE v_table oid := to_regclass('public.air_hitl_approvals');
BEGIN
  IF v_table IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_class WHERE oid = v_table AND relrowsecurity
  ) OR (SELECT count(*) FROM pg_policy
        WHERE polrelid = v_table AND polpermissive AND polcmd IN ('*','r','a','w')) <> 3
    OR (SELECT count(*) FROM pg_policy
        WHERE polrelid = v_table AND polpermissive
          AND polroles = ARRAY['authenticated'::regrole::oid]
          AND ((polname = 'hitl_select_org_members' AND polcmd = 'r')
            OR (polname = 'hitl_insert_org_members' AND polcmd = 'a')
            OR (polname = 'hitl_decide_privileged' AND polcmd = 'w'))) <> 3 THEN
    RAISE EXCEPTION 'Unexpected HITL approval policy layout; no changes applied';
  END IF;
END;
$hitl_scope$;

ALTER POLICY hitl_select_org_members ON public.air_hitl_approvals
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_hitl_approvals.organization_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
  ));

ALTER POLICY hitl_insert_org_members ON public.air_hitl_approvals
  WITH CHECK (status = 'pending' AND EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_hitl_approvals.organization_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
  ));

ALTER POLICY hitl_decide_privileged ON public.air_hitl_approvals
  USING (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_hitl_approvals.organization_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND m.role IN ('owner','admin','manager','pharmacist')
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = air_hitl_approvals.organization_id
      AND m.user_id = (SELECT auth.uid())
      AND m.status = 'active'
      AND m.role IN ('owner','admin','manager','pharmacist')
  ));

COMMIT;
