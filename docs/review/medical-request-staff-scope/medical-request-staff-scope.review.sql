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
REVOKE ALL ON SCHEMA medical_request_security FROM PUBLIC, anon, authenticated, service_role;
CREATE TABLE medical_request_security.source_binding (
  source_key text PRIMARY KEY CHECK (source_key='muslly_public_store'),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  verified_at timestamptz NOT NULL,
  verification_reference text NOT NULL CHECK (length(trim(verification_reference))>0)
);
REVOKE ALL ON medical_request_security.source_binding FROM PUBLIC, anon, authenticated, service_role;
-- The binding table is not exposed to the writer, even for reads.
-- A private trigger uses specific owner privilege to validate and lock the
-- current source binding and active organization within the insert transaction.
-- Its schema and EXECUTE are not granted to ordinary caller roles.
CREATE FUNCTION medical_request_security.guard_request_scope() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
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
  WHERE b.source_key='muslly_public_store' AND o.status='active'
  FOR SHARE OF b,o;
  IF bound_org IS NULL OR NEW.organization_id IS DISTINCT FROM bound_org OR NEW.status <> 'new' THEN
    RAISE EXCEPTION 'medical request source binding unverified' USING ERRCODE='42501';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION medical_request_security.guard_request_scope() FROM PUBLIC, anon, authenticated, service_role;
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
-- Trusted narrow RPC. No read of medical_requests, no SELECT RETURNING, no
-- upsert, no duplicate acknowledgement, no tenant supplied by guest clients.
-- The server supplies verified deployment org; the above trigger checks and
-- locks authoritative binding before insertion succeeds. A mismatch rejects
-- the entire transaction without a receipt.
CREATE FUNCTION public.submit_bound_medical_request(
  p_request_id uuid,
  p_organization_id uuid,
  p_full_name text,
  p_phone text,
  p_request_type text,
  p_note text
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
  IF p_request_id IS NULL OR p_request_id::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
     OR p_organization_id IS NULL
     OR p_full_name IS NULL OR length(trim(p_full_name)) NOT BETWEEN 2 AND 120
     OR p_phone IS NULL OR p_phone !~ '^\+?[0-9]{7,15}$'
     OR p_request_type IS NULL OR p_request_type NOT IN ('medication','consultation','delivery','other')
     OR length(p_note)>500
  THEN RAISE EXCEPTION 'medical request input invalid' USING ERRCODE='22023';
  END IF;
  INSERT INTO public.medical_requests(id, organization_id, full_name, phone, request_type, note, status)
    VALUES(p_request_id,p_organization_id,trim(p_full_name),p_phone,p_request_type,nullif(trim(p_note),''),'new');
  RETURN p_request_id;
END $$;
REVOKE ALL ON FUNCTION public.submit_bound_medical_request(uuid,uuid,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_bound_medical_request(uuid,uuid,text,text,text,text) TO service_role;
COMMIT;
