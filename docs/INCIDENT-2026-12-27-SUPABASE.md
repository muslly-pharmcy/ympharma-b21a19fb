# Storefront incident — 2026-12-27

## Evidence and corrective action
* The customer-facing maintenance flag had been enabled since 2026-12-17, not during the 27 December performance migrations. Restored operating mode with a compare-and-set update of only that flag at 02:34 UTC.
* PostgreSQL logs show catalog_barcodes SELECT failures before and after optimization. The anonymous RLS predicate referenced catalog_products.organization_id, intentionally not granted to anon. The error was reproduced under the actual anon role. Migration 20261227023547 split the read policy by role for barcodes and aliases. The member policy expression remains unchanged; the anonymous read predicate is exactly public + approved. No grants, no RLS bypass, no product mutation.
* Browser error sink was sending report.boundary where the existing error_logs constraint accepts only client/server. Four local synthetic regression tests: baseline 1 pass/3 fail, corrected 4 pass. Keep the existing DB check and preserve bounded boundary in extra.
* Live browser smoke: main, shop, product detail, search for Arabic paracetamol (17 results), 15,234 published catalog entries. This does not prove all signed-in routes or the user's local connection.

## Release gate (mandatory for all subsequent database optimizations)
1. Record actual project reference and deployed app revision; coordinate a single writer and freeze production changes during investigation.
2. Save exact schema/ACL/policy/index definitions and tested, targeted rollback; test on an isolated clone using both anon and two distinct synthetic organizations, not admin-only queries.
3. Run scripts/storefront-post-migration-readiness.sql read-only against the correct target. Run browser checks for /, /shop, search, product, contact and public drug guide; test staff authentication and tenant scope in staging. No ordering, message sending or financial writes on production.
4. Apply one bounded, reversible migration batch. Rerun the same gate and inspect recent errors and latency. Stop on any failure or unexpected permission/data change. Do not blanket-restore a shared database: it would risk erasing new records and other app changes.
5. Record exact migration, commit, evidence and before/after outcomes. Do not claim a fix from a 200 response or a dashboard alone.

## Recorded production change (not a second auto-applied migration)
The following is the applied, guarded SQL; do not replay automatically. Restore ONLY this exact repair if independently validated and necessary (restore previous role list and remove the two new policies in one short transaction; it would reintroduce the guest ACL error).
```sql
BEGIN;
SET LOCAL lock_timeout='500ms';
SET LOCAL statement_timeout='5s';
SET LOCAL search_path=public,pg_catalog,pg_temp;
LOCK TABLE public.catalog_barcodes,public.catalog_product_aliases IN ACCESS EXCLUSIVE MODE NOWAIT;
DO $guard$
BEGIN
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND roles='{anon,authenticated}' AND cmd='SELECT' AND permissive='PERMISSIVE' AND with_check IS NULL AND (tablename,policyname,md5(qual)) IN (
 ('catalog_barcodes','cat_barcode_read','c0b1aba75fddcf0faca413c8ad084d1c'),
 ('catalog_product_aliases','cat_alias_read','10681de3322eed6dec50196ed72eda37'),
 ('catalog_products','cat_products_public_read','ec869d4930cc5e5c0c89ffa2edd19d72')))<>3
 OR has_column_privilege('anon','public.catalog_products','organization_id','SELECT')
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relname IN ('catalog_products','catalog_barcodes','catalog_product_aliases') AND c.relrowsecurity)<>3
 THEN RAISE EXCEPTION 'Catalog policy/ACL drift - stop'; END IF;
END $guard$;
ALTER POLICY cat_barcode_read ON public.catalog_barcodes TO authenticated;
ALTER POLICY cat_alias_read ON public.catalog_product_aliases TO authenticated;
CREATE POLICY cat_barcode_anon_approved_public ON public.catalog_barcodes FOR SELECT TO anon USING (
 EXISTS (SELECT 1 FROM public.catalog_products p WHERE p.id=catalog_barcodes.product_id AND p.is_public AND p.status='approved'));
CREATE POLICY cat_alias_anon_approved_public ON public.catalog_product_aliases FOR SELECT TO anon USING (
 EXISTS (SELECT 1 FROM public.catalog_products p WHERE p.id=catalog_product_aliases.product_id AND p.is_public AND p.status='approved'));
SET LOCAL ROLE anon;
DO $probe$ BEGIN
 PERFORM id, product_id, barcode, symbology, is_primary FROM public.catalog_barcodes LIMIT 1;
 PERFORM id, product_id, alias, alias_normalized FROM public.catalog_product_aliases LIMIT 1;
 IF NOT EXISTS (SELECT 1 FROM public.catalog_products WHERE is_public AND status='approved') THEN RAISE EXCEPTION 'Public catalog empty'; END IF;
END $probe$;
RESET ROLE;
DO $check$ BEGIN
 IF (SELECT count(*) FROM pg_policies WHERE schemaname='public' AND roles='{authenticated}' AND cmd='SELECT' AND (tablename,policyname,md5(qual)) IN (('catalog_barcodes','cat_barcode_read','c0b1aba75fddcf0faca413c8ad084d1c'),('catalog_product_aliases','cat_alias_read','10681de3322eed6dec50196ed72eda37')))<>2
 OR has_column_privilege('anon','public.catalog_products','organization_id','SELECT')
 THEN RAISE EXCEPTION 'Authenticated ACL or predicate drift'; END IF;
END $check$;
COMMIT;
```
