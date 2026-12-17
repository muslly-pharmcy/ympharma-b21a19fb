-- Run independently on each authorized database. Nonpublic rows contribute
-- only a code fingerprint and visibility flag, never names or other fields.
SELECT
  CASE WHEN NULLIF(btrim(store_code), '') IS NULL THEN NULL
       ELSE encode(sha256(convert_to(btrim(store_code), 'UTF8')), 'hex') END AS code_hash,
  (is_public IS TRUE AND status::text = 'approved') AS published,
  CASE WHEN is_public IS TRUE AND status::text = 'approved'
       THEN encode(sha256(convert_to(jsonb_build_array(name_ar, name_en, requires_prescription)::text, 'UTF8')), 'hex')
       ELSE repeat('0',64) END AS field_hash
FROM public.catalog_products
WHERE NULLIF(btrim(store_code), '') IS NOT NULL
   OR (is_public IS TRUE AND status::text = 'approved');
