BEGIN;

-- Reconcile the approved organization-creation policy with fresh installs.
-- An unexpected policy shape is not a license to replace a custom policy.
DO $guard$
DECLARE
  insert_policy_count integer;
  previous_check text;
  previous_default text;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_class
    WHERE oid = 'public.organizations'::regclass AND relrowsecurity
  ) THEN
    RAISE EXCEPTION 'organizations RLS must already be enabled';
  END IF;

  SELECT count(*) INTO insert_policy_count
  FROM pg_policy
  WHERE polrelid = 'public.organizations'::regclass
    AND polpermissive AND polcmd IN ('a', '*');

  SELECT regexp_replace(replace(pg_get_expr(polwithcheck, polrelid), 'public.', ''), '[[:space:]()]', '', 'g')
  INTO previous_check
  FROM pg_policy
  WHERE polrelid = 'public.organizations'::regclass
    AND polname = 'orgs_insert_authenticated'
    AND polpermissive AND polcmd = 'a'
    AND polroles = ARRAY['authenticated'::regrole::oid];

  IF insert_policy_count <> 1 OR previous_check IS NULL OR previous_check NOT IN (
    'auth.uidISNOTNULL',
    'created_by=SELECTauth.uidASuidANDis_owner_or_adminSELECTauth.uidASuid'
  ) THEN
    RAISE EXCEPTION 'Unexpected organizations INSERT policy; review the target before migration';
  END IF;

  SELECT pg_get_expr(d.adbin, d.adrelid) INTO previous_default
  FROM pg_attrdef d
  JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
  WHERE d.adrelid = 'public.organizations'::regclass AND a.attname = 'created_by';

  IF previous_default IS NOT NULL AND previous_default <> 'auth.uid()' THEN
    RAISE EXCEPTION 'Unexpected organizations.created_by default; review the target before migration';
  END IF;

  IF previous_default IS NULL THEN
    ALTER TABLE public.organizations ALTER COLUMN created_by SET DEFAULT auth.uid();
  END IF;
  IF previous_check = 'auth.uidISNOTNULL' THEN
    ALTER POLICY orgs_insert_authenticated ON public.organizations TO authenticated
      WITH CHECK (created_by = (SELECT auth.uid()) AND public.is_owner_or_admin((SELECT auth.uid())));
  END IF;
END;
$guard$;

-- Existing security migrations designate this internal routine service-only.
-- Keep its implementation and service permission; remove ordinary API access.
REVOKE EXECUTE ON FUNCTION public.ack_staff_alert(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ack_staff_alert(uuid) TO service_role;

DO $verify$
BEGIN
  IF has_function_privilege('anon', 'public.ack_staff_alert(uuid)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.ack_staff_alert(uuid)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.ack_staff_alert(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected effective privileges for ack_staff_alert';
  END IF;
END;
$verify$;

COMMIT;
