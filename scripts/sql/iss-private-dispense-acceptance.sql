-- Synthetic fixtures, disposable PostgreSQL only.
\set ON_ERROR_STOP 1
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
-- Model legacy Supabase automatic grants and prove that the migration removes them.
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated;
CREATE TABLE public.organizations (id uuid PRIMARY KEY);
CREATE TABLE public.branches (id uuid PRIMARY KEY, organization_id uuid NOT NULL, is_active boolean NOT NULL);
CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL, user_id uuid NOT NULL, role text NOT NULL,
  status text NOT NULL, branch_scope uuid[] NOT NULL
);
GRANT SELECT ON public.branches, public.organization_members TO authenticated;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_own_membership ON public.organization_members FOR SELECT TO authenticated USING (user_id=(SELECT auth.uid()));
CREATE POLICY fixture_organization_branches ON public.branches FOR SELECT TO authenticated USING (
  EXISTS (SELECT 1 FROM public.organization_members m WHERE m.organization_id=branches.organization_id AND m.user_id=(SELECT auth.uid()))
);

INSERT INTO public.organizations VALUES ('10000000-0000-0000-0000-000000000001'), ('10000000-0000-0000-0000-000000000002');
INSERT INTO public.branches VALUES
 ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',true),
 ('20000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',true),
 ('20000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',false),
 ('20000000-0000-0000-0000-000000000004','10000000-0000-0000-0000-000000000002',true);
INSERT INTO public.organization_members VALUES
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000001','pharmacist','active','{20000000-0000-0000-0000-000000000001,20000000-0000-0000-0000-000000000003}'),
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000002','manager','active','{20000000-0000-0000-0000-000000000001}'),
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000003','staff','active','{20000000-0000-0000-0000-000000000001}'),
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000004','pharmacist','suspended','{20000000-0000-0000-0000-000000000001}'),
 ('10000000-0000-0000-0000-000000000002','30000000-0000-0000-0000-000000000005','manager','active','{20000000-0000-0000-0000-000000000004}'),
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000006','owner','active','{20000000-0000-0000-0000-000000000001}'),
 ('10000000-0000-0000-0000-000000000001','30000000-0000-0000-0000-000000000007','manager','active','{}');

\ir ../../docs/deployment/iss-private-dispensing-isolated-candidate.sql

INSERT INTO public.iss_private_dispense_snapshots
 (organization_id, branch_id, issuer_ref, beneficiary_ref_mac, source_invoice_ref, dispensed_at, display_name, historical_items)
SELECT organization_id, id, 'fixture-issuer', repeat('a',64), 'fixture-invoice', now(), CASE WHEN organization_id='10000000-0000-0000-0000-000000000002' THEN 'Mock second organization' ELSE 'Mock subject' END,
       '[{"recordedName":"Synthetic item","quantity":1,"unit":"pack"}]'::jsonb FROM public.branches;

CREATE FUNCTION public.fixture_assert(ok boolean, scenario text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS DISTINCT FROM TRUE THEN RAISE EXCEPTION 'failed: %', scenario; END IF;
  RETURN 'passed: ' || scenario;
END; $$;
SET ROLE anon;
SELECT public.fixture_assert(NOT has_table_privilege('public.iss_private_dispense_snapshots','SELECT'), 'anonymous receives no SELECT privilege');
RESET ROLE;
SET ROLE service_role;
SELECT public.fixture_assert(NOT has_table_privilege('public.iss_private_dispense_snapshots','SELECT,INSERT,UPDATE,DELETE,TRUNCATE'), 'service role cannot read or write the dormant table');
RESET ROLE;

SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000001',false);
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.iss_private_dispense_snapshots), 'pharmacist sees only one active assigned branch');
SELECT public.fixture_assert(has_column_privilege('public.iss_private_dispense_snapshots','display_name','SELECT') AND NOT has_column_privilege('public.iss_private_dispense_snapshots','beneficiary_ref_mac','SELECT') AND NOT has_column_privilege('public.iss_private_dispense_snapshots','source_invoice_ref','SELECT'), 'client cannot read hidden linkage identifiers');
SELECT public.fixture_assert(NOT has_table_privilege('public.iss_private_dispense_snapshots','INSERT') AND NOT has_table_privilege('public.iss_private_dispense_snapshots','UPDATE') AND NOT has_table_privilege('public.iss_private_dispense_snapshots','DELETE'), 'no client write');
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',false);
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.iss_private_dispense_snapshots), 'authorized manager sees assigned branch');
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000003',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.iss_private_dispense_snapshots), 'ordinary employee blocked even with branch');
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000004',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.iss_private_dispense_snapshots), 'suspended pharmacist blocked');
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000005',false);
SELECT public.fixture_assert((SELECT count(*)=1 FROM public.iss_private_dispense_snapshots) AND EXISTS (SELECT 1 FROM public.iss_private_dispense_snapshots WHERE display_name='Mock second organization'), 'no cross-organization disclosure');
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000006',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.iss_private_dispense_snapshots), 'owner role alone does not inherit access');
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000007',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.iss_private_dispense_snapshots), 'manager without explicit branch blocked');
RESET ROLE;
UPDATE public.organization_members SET status='suspended' WHERE user_id='30000000-0000-0000-0000-000000000002';
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','30000000-0000-0000-0000-000000000002',false);
SELECT public.fixture_assert((SELECT count(*)=0 FROM public.iss_private_dispense_snapshots), 'access revocation takes effect immediately');
RESET ROLE;
