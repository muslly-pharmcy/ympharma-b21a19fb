-- Disposable HTTP fixture only. Never apply to any actual database.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'catalog_acl_lab_http' OR inet_server_addr() IS NOT NULL
 OR inet_client_addr() IS NOT NULL OR current_setting('catalog_acl.fixture_id',true)
 IS DISTINCT FROM 'isolated-synthetic-catalog-acl-stage-c-v1' THEN
 RAISE EXCEPTION 'isolated socket fixture required';
 END IF;
 IF EXISTS (SELECT 1 FROM pg_roles r JOIN pg_class c ON c.oid='public.catalog_products'::regclass
 WHERE r.rolname IN ('anon','authenticated') AND (r.rolsuper OR r.rolbypassrls OR pg_has_role(r.oid,c.relowner,'USAGE')))
 THEN RAISE EXCEPTION 'owner/bypass drift'; END IF;
END $guard$;
REVOKE SELECT(description_ar,description_en) ON public.catalog_products FROM anon;
REVOKE SELECT ON public.catalog_products FROM authenticated;
-- Explicit allowlist in the *synthetic* catalog schema only. No implicit schema-derived grants.
GRANT SELECT(id,organization_id,owner_org_id,category_id,name_ar,name_en,generic_name,brand,manufacturer,barcode,
 active_ingredients,dosage_form,strength,status,is_public,verified_at,verified_by,created_by,
 created_at,updated_at,requires_prescription,sbdma_official_price,manufacturer_country,store_code,
 pack_unit,image_url,agent_name,supplier_name_text) ON public.catalog_products TO authenticated;
DO $check$
BEGIN
 IF EXISTS (SELECT 1 FROM unnest(ARRAY['anon','authenticated']) AS role_name
 CROSS JOIN unnest(ARRAY['description_ar','description_en','metadata']) AS column_name
 WHERE has_column_privilege(role_name,'public.catalog_products',column_name,'SELECT')
 OR has_table_privilege(role_name,'public.catalog_products','SELECT'))
 THEN RAISE EXCEPTION 'effective raw privilege remains'; END IF;
 IF NOT has_table_privilege('authenticated','public.catalog_products','INSERT')
 OR NOT has_table_privilege('authenticated','public.catalog_products','UPDATE')
 OR NOT has_table_privilege('authenticated','public.catalog_products','DELETE')
 OR NOT has_table_privilege('service_role','public.catalog_products','SELECT')
 THEN RAISE EXCEPTION 'unexpected mutation/service ACL drift'; END IF;
END $check$;
-- New synthetic schema-cache marker proves the API observed the candidate
-- DDL before testing its ACLs; no data and no privileged access.
CREATE FUNCTION public.stage_c_reload_marker() RETURNS text
LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS
$$ SELECT 'stage-c-candidate-v1'::text $$;
REVOKE ALL ON FUNCTION public.stage_c_reload_marker() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stage_c_reload_marker() TO anon;
COMMIT;
