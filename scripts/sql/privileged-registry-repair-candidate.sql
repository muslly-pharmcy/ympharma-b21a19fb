-- Staged candidate: repair registry identities; never change function EXECUTE ACLs.
-- The two default argument overloads are identified by their full type signature.
BEGIN;

DO $precheck$
DECLARE
  pair record;
BEGIN
  FOR pair IN SELECT * FROM (VALUES
    ('public.approve_classification(uuid)', 'public.approve_classification(uuid, jsonb)'),
    ('public.cancel_transfer(uuid)', 'public.cancel_transfer(uuid, text)')
  ) AS mappings(old_signature, new_signature)
  LOOP
    -- Unexpected drift must abort rather than silently reassign policy scope.
    IF to_regprocedure(pair.old_signature) IS NOT NULL
       OR to_regprocedure(pair.new_signature) IS NULL
       OR (
         SELECT count(*) FROM public.privileged_definer_functions
         WHERE function_signature IN (pair.old_signature, pair.new_signature)
       ) <> 1
    THEN
      RAISE EXCEPTION 'Unexpected privileged registry identity drift: %', pair.old_signature;
    END IF;
    UPDATE public.privileged_definer_functions
      SET function_signature = pair.new_signature
      WHERE function_signature = pair.old_signature;
  END LOOP;
END;
$precheck$;

-- pg_get_function_identity_arguments includes input argument names. The
-- registry instead identifies overloads by schema, name and input TYPES.
-- Preserve the view's columns, owner, existing grants and invoker setting.
CREATE OR REPLACE VIEW public.v_privileged_definer_grants
WITH (security_invoker = true) AS
SELECT
  pg_catalog.format('%I.%I(%s)', n.nspname, p.proname,
                    pg_catalog.oidvectortypes(p.proargtypes)) AS function_signature,
  p.prosecdef AS is_security_definer,
  pg_catalog.has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_can_execute,
  pg_catalog.has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_can_execute,
  (p.proconfig IS NOT NULL AND EXISTS (
    SELECT 1 FROM pg_catalog.unnest(p.proconfig) c WHERE c LIKE 'search_path=%'
  )) AS search_path_locked
FROM pg_catalog.pg_proc p
JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 'public';

DO $verify$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.privileged_definer_functions)
     OR EXISTS (
      SELECT 1 FROM public.privileged_definer_functions r
      LEFT JOIN public.v_privileged_definer_grants g USING (function_signature)
      WHERE g.function_signature IS NULL
        OR NOT g.is_security_definer
        OR g.anon_can_execute
        OR NOT g.search_path_locked
    ) THEN
    RAISE EXCEPTION 'Privileged function registry incomplete or ACL contract violated';
  END IF;
END;
$verify$;
COMMIT;
