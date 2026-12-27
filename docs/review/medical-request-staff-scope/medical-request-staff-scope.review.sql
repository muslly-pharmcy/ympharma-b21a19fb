-- REVIEW ONLY. Do not put in automated migrations or apply to production.
-- Requires a coordinated, tested intake cutover plus independently verified organization.
BEGIN;
-- Fail if live policy set diverged since metadata-only audit.
DO $$
BEGIN
  IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND tablename='medical_requests') <> 3
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='medical_requests' AND policyname='admins_read_requests' AND cmd='SELECT')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='medical_requests' AND policyname='admins_update_requests' AND cmd='UPDATE')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='medical_requests' AND policyname='anyone_can_submit_request' AND cmd='INSERT')
  THEN RAISE EXCEPTION 'medical_requests policy drift: re-audit before cutover';
  END IF;
END $$;

ALTER TABLE public.medical_requests
  ADD COLUMN organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT;
-- No bulk attribution: existing records stay NULL (quarantined from staff).
CREATE INDEX medical_requests_org_created_idx
  ON public.medical_requests (organization_id, created_at DESC) WHERE organization_id IS NOT NULL;

-- Configuration only: not a duplicate request or customer table.
-- No row is inserted by this migration. An independent owner/DBA must verify
-- the actual storefront organization before binding the source.
CREATE SCHEMA medical_request_security;
REVOKE ALL ON SCHEMA medical_request_security FROM PUBLIC, anon, authenticated;
CREATE TABLE medical_request_security.source_binding (
  source_key text PRIMARY KEY CHECK (source_key='muslly_public_store'),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  verified_at timestamptz NOT NULL,
  verification_reference text NOT NULL CHECK (length(trim(verification_reference))>0)
);
REVOKE ALL ON medical_request_security.source_binding FROM PUBLIC, anon, authenticated, service_role;
GRANT USAGE ON SCHEMA medical_request_security TO service_role;
GRANT SELECT ON medical_request_security.source_binding TO service_role;

-- Invoker privilege is intentional. Only service_role's intake code is
-- permitted to INSERT, and it can read the private binding, not alter it.
CREATE FUNCTION medical_request_security.guard_request_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE bound_org uuid;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.organization_id IS DISTINCT FROM OLD.organization_id THEN
      RAISE EXCEPTION 'medical request organization immutable' USING ERRCODE='42501';
    END IF;
    RETURN NEW;
  END IF;
  SELECT b.organization_id INTO bound_org
  FROM medical_request_security.source_binding b
  JOIN public.organizations o ON o.id=b.organization_id
  WHERE b.source_key='muslly_public_store' AND o.status='active';
  IF bound_org IS NULL OR NEW.organization_id IS DISTINCT FROM bound_org OR NEW.status <> 'new' THEN
    RAISE EXCEPTION 'medical request source binding unverified' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION medical_request_security.guard_request_scope() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER enforce_medical_request_scope
  BEFORE INSERT OR UPDATE OF organization_id ON public.medical_requests
  FOR EACH ROW EXECUTE FUNCTION medical_request_security.guard_request_scope();

DROP POLICY admins_read_requests ON public.medical_requests;
DROP POLICY admins_update_requests ON public.medical_requests;
DROP POLICY anyone_can_submit_request ON public.medical_requests;
ALTER TABLE public.medical_requests ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.medical_requests FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.medical_requests TO authenticated;
GRANT UPDATE(status) ON public.medical_requests TO authenticated;
-- Do not grant INSERT, DELETE, or TRUNCATE to clients. The trusted server
-- must write explicitly bound organization_id with no client-facing org input.

CREATE POLICY medical_request_org_admin_read ON public.medical_requests
FOR SELECT TO authenticated USING (
  organization_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.organizations o ON o.id=m.organization_id
    WHERE m.organization_id=medical_requests.organization_id
      AND m.user_id=(SELECT auth.uid()) AND m.status='active'
      AND m.role::text IN ('owner','admin') AND cardinality(m.branch_scope)=0
      AND o.status='active'
  )
);
CREATE POLICY medical_request_org_admin_update ON public.medical_requests
FOR UPDATE TO authenticated USING (
  organization_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.organizations o ON o.id=m.organization_id
    WHERE m.organization_id=medical_requests.organization_id
      AND m.user_id=(SELECT auth.uid()) AND m.status='active'
      AND m.role::text IN ('owner','admin') AND cardinality(m.branch_scope)=0
      AND o.status='active'
  )
) WITH CHECK (
  organization_id IS NOT NULL
  AND EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.organizations o ON o.id=m.organization_id
    WHERE m.organization_id=medical_requests.organization_id
      AND m.user_id=(SELECT auth.uid()) AND m.status='active'
      AND m.role::text IN ('owner','admin') AND cardinality(m.branch_scope)=0
      AND o.status='active'
  )
);
COMMIT;
