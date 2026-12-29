-- Review-only synthetic lab proposal. Not a production migration.
\set ON_ERROR_STOP on
BEGIN;
DO $lab$
BEGIN
 IF current_database() !~ '^catalog_acl_lab_[a-z0-9]+$'
 OR current_setting('catalog_acl.fixture_id',true) IS DISTINCT FROM 'isolated-synthetic-catalog-acl-stage-b-v1'
 OR inet_server_addr() IS NOT NULL OR inet_client_addr() IS NOT NULL THEN
  RAISE EXCEPTION 'isolated stage-b fixture required';
 END IF;
 IF to_regprocedure('public.catalog_staff_description_review_v1(uuid,uuid,uuid)') IS NOT NULL THEN
  RAISE EXCEPTION 'existing contract; inspect before replacement';
 END IF;
END $lab$;

CREATE FUNCTION public.catalog_staff_description_review_v1(
 _actor_id uuid, _selected_org uuid, _product_id uuid
)
RETURNS TABLE(product_id uuid, organization_id uuid, description_ar text, description_en text)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $sql$
 WITH active AS (
   SELECT m.organization_id,m.role,m.branch_scope,m.created_at,
          dense_rank() OVER (ORDER BY m.created_at ASC NULLS LAST) AS first_rank
   FROM public.organization_members AS m
   WHERE m.user_id=_actor_id AND m.status='active'
 ),
 selected AS (
   SELECT a.organization_id,a.role,a.branch_scope
   FROM active AS a
   WHERE a.first_rank=1
   AND (SELECT count(*) FROM active AS t WHERE t.first_rank=1)=1
   AND NOT EXISTS(SELECT 1 FROM active AS t WHERE t.created_at IS NULL OR t.organization_id IS NULL)
 )
 SELECT p.id,p.organization_id,p.description_ar,p.description_en
 FROM selected AS s JOIN public.catalog_products AS p ON p.organization_id=s.organization_id
 WHERE current_user='service_role'
 AND _actor_id IS NOT NULL AND _selected_org IS NOT NULL AND _product_id IS NOT NULL
 AND s.organization_id=_selected_org AND p.id=_product_id
 AND s.branch_scope='{}'::uuid[]
 AND s.role::text IN ('owner','admin','manager','pharmacist')
 AND EXISTS(SELECT 1 FROM public.role_permissions AS rp WHERE rp.role=s.role AND rp.permission_key='catalog.read')
 AND public.has_org_permission(_actor_id,s.organization_id,'catalog.read',NULL::uuid) IS TRUE;
$sql$;
REVOKE ALL ON FUNCTION public.catalog_staff_description_review_v1(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.catalog_staff_description_review_v1(uuid,uuid,uuid) TO service_role;
DO $gate$
DECLARE f oid := 'public.catalog_staff_description_review_v1(uuid,uuid,uuid)'::regprocedure;
BEGIN
 IF has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('authenticated',f,'EXECUTE')
 OR NOT has_function_privilege('service_role',f,'EXECUTE')
 OR EXISTS(SELECT 1 FROM pg_proc p WHERE p.oid=f AND (p.prosecdef OR p.provolatile<>'s'))
 THEN RAISE EXCEPTION 'staff raw function effective privilege drift'; END IF;
END $gate$;
-- Fixture-only role assertions are inserted here, before rollback.
-- Existing catalog table ACL and RLS untouched.
ROLLBACK;
