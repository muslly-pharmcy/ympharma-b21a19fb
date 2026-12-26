-- REVIEW ONLY. Legacy automatic membership assignment selects an arbitrary
-- active organization and can create an owner. Disable direct service RPC
-- execution until all enrollment callers and authorized target contracts are verified.
BEGIN;
REVOKE EXECUTE ON FUNCTION public.ensure_user_organization(uuid)
  FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
