-- Disposable fixture only; never a deployment. Stage A/B fixture tables already seeded.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
 IF current_database() <> 'catalog_acl_lab_http' OR inet_server_addr() IS NOT NULL
 OR inet_client_addr() IS NOT NULL OR current_setting('catalog_acl.fixture_id',true)
 IS DISTINCT FROM 'isolated-synthetic-catalog-acl-stage-c-v1' THEN
 RAISE EXCEPTION 'isolated socket fixture required';
 END IF;
END $guard$;
CREATE ROLE authenticator LOGIN NOINHERIT PASSWORD 'stage-c-fixture-authenticator-only';
GRANT anon, authenticated,service_role TO authenticator;
-- PostgREST uses request.jwt.claims; do not infer issuer solely from token role.
CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS
$$ SELECT NULLIF(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'sub','')::uuid $$;
CREATE FUNCTION public.stage_c_request_guard() RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $guard$
DECLARE claims jsonb := coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}');
headers jsonb := coalesce(nullif(current_setting('request.headers',true),'')::jsonb,'{}');
BEGIN
 IF current_user='anon' AND NOT (headers ? 'authorization')
 AND (claims='{}'::jsonb OR claims=jsonb_build_object('role','anon')) THEN RETURN; END IF;
 IF claims->>'role' IS DISTINCT FROM current_user::text
 OR current_user NOT IN ('anon','authenticated','service_role')
 OR claims->>'iss' IS DISTINCT FROM 'https://stage-c.synthetic.invalid'
 OR claims->>'aud' IS DISTINCT FROM 'catalog-acl-fixture'
 OR jsonb_typeof(claims->'sub') IS DISTINCT FROM 'string'
 OR claims->>'sub' !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
 OR claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
 OR NOT (CASE WHEN jsonb_typeof(claims->'exp')='number'
   THEN (claims->>'exp')::numeric > extract(epoch from clock_timestamp()) ELSE false END)
 THEN RAISE EXCEPTION 'invalid synthetic claim' USING ERRCODE='28000'; END IF;
END $guard$;
REVOKE ALL ON FUNCTION public.stage_c_request_guard() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stage_c_request_guard() TO anon,authenticated,service_role;
-- Existing write policy is unchanged; Stage B synthetic permission fixture had read only.
INSERT INTO public.role_permissions VALUES ('owner','catalog.write');
UPDATE public.catalog_products SET metadata='{"note":"SYNTH-METADATA-PRIVATE"}' WHERE id='11111111-1111-4111-8111-111111111111';
