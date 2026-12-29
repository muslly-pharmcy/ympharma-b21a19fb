-- Additional *synthetic* subset-only removal after proven Stage C ACL.
-- No live migration. Preserve existing DML grants.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'catalog_acl_lab_http' OR inet_server_addr() IS NOT NULL
 OR inet_client_addr() IS NOT NULL OR current_setting('catalog_acl.fixture_id',true)
 IS DISTINCT FROM 'isolated-synthetic-catalog-acl-stage-c-v1' THEN RAISE EXCEPTION 'fixture only'; END IF;
END $guard$;
REVOKE SELECT(owner_org_id,verified_at,verified_by,created_by) ON public.catalog_products FROM authenticated;
DO $guard$
BEGIN
 IF EXISTS (SELECT 1 FROM unnest(ARRAY['owner_org_id','verified_at','verified_by','created_by','description_ar','description_en','metadata']) AS c
 WHERE has_column_privilege('authenticated','public.catalog_products',c,'SELECT'))
 THEN RAISE EXCEPTION 'residual protected grant'; END IF;
 IF EXISTS (SELECT 1 FROM unnest(ARRAY['id','organization_id','category_id','name_ar','name_en','generic_name','brand','manufacturer',
 'manufacturer_country','barcode','active_ingredients','dosage_form','strength','status','is_public','requires_prescription','store_code',
 'pack_unit','image_url','created_at','updated_at','sbdma_official_price','supplier_name_text','agent_name']) AS c
 WHERE NOT has_column_privilege('authenticated','public.catalog_products',c,'SELECT'))
 THEN RAISE EXCEPTION 'missing fixture projection'; END IF;
 IF NOT has_table_privilege('authenticated','public.catalog_products','INSERT')
 OR NOT has_table_privilege('authenticated','public.catalog_products','UPDATE')
 OR NOT has_table_privilege('authenticated','public.catalog_products','DELETE')
 THEN RAISE EXCEPTION 'mutation ACL drift'; END IF;
END $guard$;
CREATE FUNCTION public.stage_d_reload_marker() RETURNS text LANGUAGE sql STABLE SECURITY INVOKER SET search_path=''
AS $$ SELECT 'stage-d-allowlist-v1'::text $$;
REVOKE ALL ON FUNCTION public.stage_d_reload_marker() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.stage_d_reload_marker() TO anon;
COMMIT;
