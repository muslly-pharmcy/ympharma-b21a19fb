-- LOCAL SYNTHETIC ONLY. This is NOT a migration. No COMMIT.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() !~ '^catalog_acl_lab_[a-z0-9]+$'
 OR current_setting('catalog_acl.fixture_id',true) IS DISTINCT FROM 'isolated-synthetic-catalog-acl-v1'
 OR inet_server_addr() IS NOT NULL OR inet_client_addr() IS NOT NULL THEN
  RAISE EXCEPTION 'isolated fixture identity/Unix socket required';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_class c WHERE c.oid='public.catalog_products'::regclass AND c.relrowsecurity) THEN
  RAISE EXCEPTION 'expected RLS';
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles r JOIN pg_class c ON c.oid='public.catalog_products'::regclass
 WHERE r.rolname='anon' AND (r.rolsuper OR r.rolbypassrls OR pg_has_role(r.oid,c.relowner,'USAGE')
 OR has_table_privilege(r.oid,c.oid,'SELECT'))) THEN
  RAISE EXCEPTION 'effective anon table SELECT/owner/bypass drift; stop';
 END IF;
END $guard$;

CREATE TEMP TABLE acl_before ON COMMIT DROP AS
SELECT r.oid role_id,a.attnum,a.attname,has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') AS allowed
FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid CROSS JOIN pg_roles r
WHERE c.oid='public.catalog_products'::regclass AND a.attnum>0 AND NOT a.attisdropped
AND r.rolname IN ('anon','authenticated','service_role');

REVOKE SELECT (description_ar, description_en) ON TABLE public.catalog_products FROM anon;
DO $verify$
BEGIN
 IF has_column_privilege('anon','public.catalog_products','description_ar','SELECT')
 OR has_column_privilege('anon','public.catalog_products','description_en','SELECT') THEN
  RAISE EXCEPTION 'residual description privilege via PUBLIC/inheritance/grant: rollback';
 END IF;
 IF EXISTS(SELECT 1 FROM acl_before b JOIN pg_roles r ON r.oid=b.role_id
 WHERE NOT (r.rolname='anon' AND b.attname IN ('description_ar','description_en'))
 AND b.allowed IS DISTINCT FROM has_column_privilege(b.role_id,'public.catalog_products'::regclass,b.attnum,'SELECT')) THEN
  RAISE EXCEPTION 'unrelated effective column grant drift';
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(ARRAY['id','category_id','name_ar','name_en','generic_name','brand','manufacturer',
 'manufacturer_country','barcode','active_ingredients','dosage_form','strength','status','is_public',
 'requires_prescription','store_code','pack_unit','image_url','created_at','updated_at','sbdma_official_price']) AS required(col)
 WHERE NOT has_column_privilege('anon','public.catalog_products',required.col,'SELECT')) THEN
  RAISE EXCEPTION 'expected public projection privilege absent';
 END IF;
END $verify$;
-- Stage A deliberately leaves authenticated raw privileges intact.
ROLLBACK;
