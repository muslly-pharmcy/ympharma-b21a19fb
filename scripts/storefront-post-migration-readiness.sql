-- Run against the actual target DB immediately before and after each migration batch.
-- Read-only. Failure is a release blocker, not a reason to grant wider permissions.
BEGIN READ ONLY;
SET LOCAL statement_timeout='5s';
SET LOCAL ROLE anon;
DO $gate$
BEGIN
 IF NOT EXISTS (SELECT id FROM public.catalog_products WHERE is_public AND status='approved') THEN
   RAISE EXCEPTION 'No published catalog products visible to guest';
 END IF;
 PERFORM id, product_id, barcode, symbology, is_primary FROM public.catalog_barcodes LIMIT 1;
 PERFORM id, product_id, alias, alias_normalized FROM public.catalog_product_aliases LIMIT 1;
 IF has_column_privilege('anon','public.catalog_products','organization_id','SELECT') THEN
   RAISE EXCEPTION 'Guest acquired private catalog organization column';
 END IF;
 IF (SELECT value FROM public.public_feature_flags() WHERE key='maintenance_mode') IS DISTINCT FROM 'false'::jsonb THEN
   RAISE EXCEPTION 'Customer-facing maintenance mode not explicitly off';
 END IF;
END $gate$;
RESET ROLE;
ROLLBACK;
