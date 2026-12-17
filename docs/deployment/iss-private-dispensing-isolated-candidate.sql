-- ISOLATED TEST CANDIDATE ONLY. This file is deliberately outside migrations.
-- Do not run against production. There is no reader, writer or account activation
-- in this draft. Use only synthetic data when exercising the policies.
BEGIN;
CREATE TABLE public.iss_private_dispense_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE RESTRICT,
  issuer_ref text NOT NULL CHECK (length(btrim(issuer_ref)) BETWEEN 1 AND 100),
  beneficiary_ref_mac text NOT NULL CHECK (beneficiary_ref_mac ~ '^[0-9a-f]{64}$'),
  source_invoice_ref text NOT NULL CHECK (length(btrim(source_invoice_ref)) BETWEEN 1 AND 120),
  dispensed_at timestamptz NOT NULL,
  -- Minimal historical facts only. Do not include phone, raw card, diagnosis, or a dosage recommendation.
  display_name text NOT NULL CHECK (length(btrim(display_name)) BETWEEN 1 AND 200),
  historical_items jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT iss_private_dispense_nonempty_items CHECK (
    CASE WHEN jsonb_typeof(historical_items)='array'
         THEN jsonb_array_length(historical_items) BETWEEN 1 AND 200
         ELSE false END
  ),
  CONSTRAINT iss_private_dispense_source_once UNIQUE (organization_id, branch_id, issuer_ref, beneficiary_ref_mac, source_invoice_ref)
);

ALTER TABLE public.iss_private_dispense_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iss_private_dispense_snapshots FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.iss_private_dispense_snapshots FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT (id, display_name, dispensed_at, historical_items)
ON public.iss_private_dispense_snapshots TO authenticated;

CREATE POLICY iss_private_dispense_active_branch_staff
ON public.iss_private_dispense_snapshots
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.organization_members m
    JOIN public.branches b ON b.id=iss_private_dispense_snapshots.branch_id
      AND b.organization_id=iss_private_dispense_snapshots.organization_id AND b.is_active IS TRUE
    WHERE m.user_id=(SELECT auth.uid())
      AND m.organization_id=iss_private_dispense_snapshots.organization_id
      AND m.status='active'
      AND m.role::text IN ('pharmacist','manager')
      AND b.id=ANY(m.branch_scope)
  )
);
-- No authenticated INSERT/UPDATE/DELETE policies; service-role ingestion is not enabled here.
-- Validate same-branch pharmacists and managers, denial of ordinary staff, external
-- organization and other branches, revocation, inactive branches and anonymous requests.
COMMIT;
