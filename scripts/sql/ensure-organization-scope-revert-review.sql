-- REVIEW ONLY. Restores the inspected original direct service EXECUTE grant.
-- Restores associated risk; use only on approved rollback.
BEGIN;
GRANT EXECUTE ON FUNCTION public.ensure_user_organization(uuid) TO service_role;
COMMIT;
