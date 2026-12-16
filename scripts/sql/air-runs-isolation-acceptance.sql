-- Disposable PostgreSQL only. Never run against a production database.
\set ON_ERROR_STOP on
DO $$ BEGIN
  IF current_database() <> 'ympharma_air_rls_test' THEN
    RAISE EXCEPTION 'Requires disposable ympharma_air_rls_test database';
  END IF;
END $$;
BEGIN;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;
CREATE TABLE public.organization_members (
  organization_id uuid NOT NULL,
  user_id uuid NOT NULL,
  status text NOT NULL
);
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.organization_members TO authenticated;
CREATE POLICY members_select_own ON public.organization_members FOR SELECT TO authenticated
  USING (user_id = auth.uid());
-- Execute the actual AIR table/policy migration from the repository.
\ir ../../supabase/migrations/20260720103843_4063e7a7-2406-40b1-b6ce-d968febc7b21.sql
-- Match production's effective grants (verified through has_table_privilege).
GRANT SELECT, INSERT, UPDATE, DELETE ON public.air_runs TO authenticated, anon;
INSERT INTO public.organization_members VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','active'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','active'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','active'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004','inactive');
INSERT INTO public.air_runs (organization_id,actor_user_id,agent_key,model,input) VALUES
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pharmacy_assistant','synthetic','alpha'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000002','pharmacy_assistant','synthetic','beta'),
 ('10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000003','pharmacy_assistant','synthetic','gamma'),
 ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000004','pharmacy_assistant','synthetic','delta');
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000001',true);
DO $$ BEGIN
 IF (SELECT count(*) FROM public.air_runs) <> 3 THEN
   RAISE EXCEPTION 'Expected original policy to expose three synthetic same-org runs';
 END IF;
END $$;
RESET ROLE;
\echo Baseline regression reproduced on synthetic fixture.
-- Proposal only, outside automatic production migrations.
\ir air-runs-owner-policy-proposal.sql
SET LOCAL ROLE authenticated;
DO $$ BEGIN
 IF (SELECT array_agg(input ORDER BY input) FROM public.air_runs) IS DISTINCT FROM ARRAY['alpha'] THEN
  RAISE EXCEPTION 'User A must see only own run';
 END IF;
 UPDATE public.air_runs SET input='blocked';
 IF FOUND THEN RAISE EXCEPTION 'Browser update must not affect rows'; END IF;
 DELETE FROM public.air_runs;
 IF FOUND THEN RAISE EXCEPTION 'Browser delete must not affect rows'; END IF;
 BEGIN
  INSERT INTO public.air_runs(organization_id,actor_user_id,agent_key,model,input)
  VALUES ('10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001','pharmacy_assistant','synthetic','blocked');
  RAISE EXCEPTION 'Browser insert must be denied';
 EXCEPTION WHEN insufficient_privilege THEN NULL;
 END;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000002',true);
DO $$ BEGIN
 IF (SELECT array_agg(input) FROM public.air_runs) IS DISTINCT FROM ARRAY['beta'] THEN RAISE EXCEPTION 'User B isolation failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000003',true);
DO $$ BEGIN
 IF (SELECT array_agg(input) FROM public.air_runs) IS DISTINCT FROM ARRAY['gamma'] THEN RAISE EXCEPTION 'Cross-organization isolation failed'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000004',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.air_runs) THEN RAISE EXCEPTION 'Inactive member can read'; END IF;
END $$;
SELECT set_config('request.jwt.claim.sub','20000000-0000-0000-0000-000000000005',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.air_runs) THEN RAISE EXCEPTION 'Non-member can read'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claim.sub','',true);
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.air_runs) THEN RAISE EXCEPTION 'Anonymous read'; END IF;
END $$;
RESET ROLE;
SET LOCAL ROLE service_role;
DO $$ BEGIN
 IF (SELECT count(*) FROM public.air_runs) <> 4 THEN RAISE EXCEPTION 'Service role visibility regression'; END IF;
END $$;
RESET ROLE;
ROLLBACK;
\echo AIR run isolation acceptance passed on synthetic PostgreSQL.
