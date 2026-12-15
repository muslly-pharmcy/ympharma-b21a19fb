BEGIN;

-- Calls must respect the same subscription row policies as direct access.
-- Do not change authorization policy here or assume an unseen policy is safe.
DO $billing_gate$
DECLARE
  v_table oid := to_regclass('public.billing_subscriptions');
  v_proc oid := to_regprocedure('public.billing_activate_plan(public.billing_audience,uuid,text,uuid,integer)');
BEGIN
  IF v_table IS NULL OR v_proc IS NULL OR NOT EXISTS (
    SELECT 1 FROM pg_class c
    WHERE c.oid = v_table AND c.relrowsecurity
      AND NOT pg_has_role('authenticated', c.relowner, 'USAGE')
      AND NOT pg_has_role('anon', c.relowner, 'USAGE')
  ) OR EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname IN ('anon','authenticated') AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'Billing activation requires the expected RLS boundary';
  END IF;
  IF (SELECT count(*) FROM pg_policy
      WHERE polrelid = v_table AND polpermissive AND polcmd IN ('*','a','w')) <> 1
     OR NOT EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = v_table AND polname = 'billing_subs_admin_write'
      AND polpermissive AND polcmd = '*'
      AND regexp_replace(replace(pg_get_expr(polqual,polrelid),'public.',''),
                         '[[:space:]()]','','g') = 'has_roleauth.uid,''admin''::app_role'
      AND regexp_replace(replace(pg_get_expr(polwithcheck,polrelid),'public.',''),
                         '[[:space:]()]','','g') = 'has_roleauth.uid,''admin''::app_role'
  ) THEN
    RAISE EXCEPTION 'Unexpected billing subscription write policy; no changes applied';
  END IF;
END
$billing_gate$;

ALTER FUNCTION public.billing_activate_plan(public.billing_audience,uuid,text,uuid,integer)
  SECURITY INVOKER;

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_proc
    WHERE oid = 'public.billing_activate_plan(public.billing_audience,uuid,text,uuid,integer)'::regprocedure
      AND prosecdef
  ) THEN
    RAISE EXCEPTION 'Billing activation still bypasses caller RLS';
  END IF;
END
$verify$;

COMMIT;
