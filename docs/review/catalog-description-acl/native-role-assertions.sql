-- Inject ONLY inside the guarded rollback transaction, after targeted REVOKE.
SET LOCAL ROLE anon;
DO $test$
DECLARE query text;
BEGIN
 FOREACH query IN ARRAY ARRAY[
 'SELECT description_ar FROM public.catalog_products',
 'SELECT description_en FROM public.catalog_products',
 'SELECT id,description_ar FROM public.catalog_products',
 'SELECT * FROM public.catalog_products',
 'SELECT id FROM public.catalog_products WHERE description_ar IS NOT NULL',
 'SELECT id FROM public.catalog_products ORDER BY description_en',
 'SELECT id FROM public.catalog_products WHERE description_en IS NOT NULL',
 'SELECT description_ar FROM public.fixture_raw',
 'SELECT description_ar FROM public.fixture_nested_raw',
 'SELECT description_ar FROM public.fixture_owner_raw'
 ] LOOP
  BEGIN
   EXECUTE query;
   RAISE EXCEPTION 'denied projection succeeded';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
 END LOOP;
 IF (SELECT count(id) FROM public.catalog_products)<>3 THEN RAISE EXCEPTION 'public list changed'; END IF;
 IF (SELECT count(id) FROM public.catalog_products WHERE name_ar ILIKE '%Synthetic%' AND is_public AND status='approved')<>3 THEN RAISE EXCEPTION 'public search changed'; END IF;
 IF (SELECT count(id) FROM (SELECT id FROM public.catalog_products ORDER BY updated_at,id LIMIT 2 OFFSET 1) AS page)<>2 THEN RAISE EXCEPTION 'pagination changed'; END IF;
 IF NOT EXISTS(SELECT id FROM public.catalog_products WHERE id='11111111-1111-4111-8111-111111111111'
  AND is_public AND status='approved' AND sbdma_official_price=123 AND barcode='SYNTH-OWN'
  AND active_ingredients='["identity"]'::jsonb AND strength='strength' AND dosage_form='form' AND manufacturer='maker'
  AND image_url='https://synthetic.invalid/image') THEN RAISE EXCEPTION 'identity/guide/price changed'; END IF;
 IF EXISTS(SELECT id FROM public.catalog_products WHERE id='77777777-7777-4777-8777-777777777777') THEN RAISE EXCEPTION 'draft exposed'; END IF;
 IF EXISTS(SELECT id FROM public.catalog_products WHERE id='88888888-8888-4888-8888-888888888888') THEN RAISE EXCEPTION 'unknown id exposed'; END IF;
 IF (SELECT count(id) FROM public.fixture_identity)<>3 THEN RAISE EXCEPTION 'identity proxy changed'; END IF;
 IF (SELECT count(id) FROM public.catalog_barcodes)<>1 OR NOT EXISTS(
 SELECT id FROM public.catalog_barcodes WHERE product_id='11111111-1111-4111-8111-111111111111' AND barcode='SYNTH-OWN') THEN
 RAISE EXCEPTION 'barcode visibility changed'; END IF;
END $test$;
RESET ROLE;
-- Explicitly demonstrate Stage A leaves other-org authenticated raw bypass.
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true) IS NOT NULL;
DO $test$
BEGIN
 IF NOT EXISTS(SELECT id FROM public.catalog_products WHERE id='33333333-3333-4333-8333-333333333333' AND description_ar IS NOT NULL AND description_en IS NOT NULL) THEN
 RAISE EXCEPTION 'fixture does not reproduce authenticated bypass'; END IF;
 IF NOT EXISTS(SELECT id FROM public.catalog_products WHERE id='77777777-7777-4777-8777-777777777777' AND description_ar IS NOT NULL) THEN
 RAISE EXCEPTION 'own staff draft read changed'; END IF;
END $test$;
RESET ROLE;
