-- SYNTHETIC isolated schema subset. No production data.
-- Principal and policy shape derived from 228475d, f500407, incident 20261227023547.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE ROLE catalog_acl_inherited NOLOGIN;
CREATE ROLE catalog_acl_owner NOLOGIN;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA public,auth TO anon,authenticated,service_role;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE SET search_path='' AS
$$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
-- Synthetic membership helpers only: not claims of deployed RBAC equivalence.
CREATE FUNCTION public.is_org_member(o uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS
$$ SELECT coalesce(o='22222222-2222-4222-8222-222222222222'::uuid AND u='44444444-4444-4444-8444-444444444444'::uuid,false) $$;
CREATE FUNCTION public.has_org_permission(u uuid,o uuid,p text,b uuid) RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS
$$ SELECT coalesce(public.is_org_member(o,u) AND p IN ('catalog.read','catalog.write'),false) $$;
CREATE TYPE public.catalog_status AS ENUM('draft','pending_review','approved','rejected','archived');
CREATE TABLE public.catalog_products (
 id uuid PRIMARY KEY, organization_id uuid, owner_org_id uuid, category_id uuid,
 name_ar text NOT NULL,name_en text,generic_name text,brand text,manufacturer text,barcode text,
 active_ingredients jsonb NOT NULL DEFAULT '[]'::jsonb,dosage_form text,strength text,
 description_ar text,description_en text,metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
 status public.catalog_status NOT NULL DEFAULT 'draft',is_public boolean NOT NULL DEFAULT false,
 verified_at timestamptz,verified_by uuid,created_by uuid,
 created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 requires_prescription boolean NOT NULL DEFAULT true,sbdma_official_price numeric,
 manufacturer_country text,store_code text,pack_unit text,image_url text,agent_name text,supplier_name_text text
);
GRANT SELECT,INSERT,UPDATE,DELETE ON public.catalog_products TO authenticated;
GRANT ALL ON public.catalog_products TO service_role;
ALTER TABLE public.catalog_products ENABLE ROW LEVEL SECURITY;
CREATE POLICY cat_products_public_read ON public.catalog_products
 FOR SELECT TO anon,authenticated USING(is_public AND status='approved');
CREATE POLICY cat_products_org_read ON public.catalog_products
 FOR SELECT TO authenticated USING(organization_id IS NOT NULL AND public.is_org_member(organization_id,auth.uid()));
CREATE POLICY cat_products_write ON public.catalog_products
 FOR ALL TO authenticated
 USING(organization_id IS NOT NULL AND public.has_org_permission(auth.uid(),organization_id,'catalog.write',NULL))
 WITH CHECK(organization_id IS NOT NULL AND public.has_org_permission(auth.uid(),organization_id,'catalog.write',NULL));
-- Exact anon allowlist from f500407.
GRANT SELECT (id,category_id,name_ar,name_en,generic_name,brand,manufacturer,barcode,
 active_ingredients,dosage_form,strength,description_ar,description_en,status,is_public,
 requires_prescription,sbdma_official_price,manufacturer_country,store_code,pack_unit,image_url,created_at,updated_at)
 ON public.catalog_products TO anon;

CREATE TABLE public.catalog_barcodes (
 id uuid PRIMARY KEY,product_id uuid NOT NULL REFERENCES public.catalog_products(id),barcode text NOT NULL,
 symbology text,is_primary boolean NOT NULL DEFAULT false,created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(product_id,barcode)
);
GRANT SELECT ON public.catalog_barcodes TO anon;
GRANT SELECT,INSERT,UPDATE,DELETE ON public.catalog_barcodes TO authenticated;
GRANT ALL ON public.catalog_barcodes TO service_role;
ALTER TABLE public.catalog_barcodes ENABLE ROW LEVEL SECURITY;
-- Recorded incident repair, not re-applying it to a live project.
CREATE POLICY cat_barcode_read ON public.catalog_barcodes FOR SELECT TO authenticated USING(
 EXISTS(SELECT 1 FROM public.catalog_products p WHERE p.id=product_id
 AND ((p.is_public AND p.status='approved') OR (auth.uid() IS NOT NULL AND public.is_org_member(p.organization_id,auth.uid()))))
);
CREATE POLICY cat_barcode_anon_approved_public ON public.catalog_barcodes FOR SELECT TO anon USING(
 EXISTS(SELECT 1 FROM public.catalog_products p WHERE p.id=catalog_barcodes.product_id AND p.is_public AND p.status='approved')
);
INSERT INTO public.catalog_products(id,organization_id,name_ar,name_en,generic_name,brand,manufacturer,
 barcode,active_ingredients,dosage_form,strength,description_ar,description_en,status,is_public,
 requires_prescription,sbdma_official_price,store_code,pack_unit,image_url)
VALUES
 ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','Synthetic own','Own','identity','brand','maker',
 'SYNTH-OWN','["identity"]','form','strength','SYNTH-RAW-AR','SYNTH-RAW-EN','approved',true,false,123,'OWN','box','https://synthetic.invalid/image'),
 ('33333333-3333-4333-8333-333333333333','55555555-5555-4555-8555-555555555555','Synthetic other','Other','identity','brand','maker',
 'SYNTH-OTHER','["identity"]','form','strength','SYNTH-OTHER-AR','SYNTH-OTHER-EN','approved',true,true,456,'OTHER','box',NULL),
 ('66666666-6666-4666-8666-666666666666',NULL,'Synthetic global','Global','identity',NULL,NULL,
 'SYNTH-GLOBAL','[]',NULL,NULL,'SYNTH-GLOBAL-AR','SYNTH-GLOBAL-EN','approved',true,true,NULL,'GLOBAL',NULL,NULL),
 ('77777777-7777-4777-8777-777777777777','22222222-2222-4222-8222-222222222222','Synthetic draft','Draft','identity',NULL,NULL,
 'SYNTH-DRAFT','[]',NULL,NULL,'SYNTH-DRAFT-AR','SYNTH-DRAFT-EN','draft',false,true,NULL,'DRAFT',NULL,NULL);
INSERT INTO public.catalog_barcodes(id,product_id,barcode,is_primary)
VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11111111-1111-4111-8111-111111111111','SYNTH-OWN',true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','77777777-7777-4777-8777-777777777777','SYNTH-DRAFT',true);
-- Representative proxy paths: actual dependency preflight still required.
CREATE VIEW public.fixture_identity WITH(security_invoker=true) AS SELECT id,name_ar,sbdma_official_price FROM public.catalog_products;
CREATE VIEW public.fixture_raw WITH(security_invoker=true) AS SELECT id,description_ar,description_en FROM public.catalog_products;
CREATE VIEW public.fixture_nested_raw WITH(security_invoker=true) AS SELECT id,description_ar FROM public.fixture_raw;
CREATE VIEW public.fixture_owner_raw AS SELECT id,description_ar,description_en FROM public.catalog_products;
REVOKE ALL ON public.fixture_owner_raw FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.fixture_identity,public.fixture_raw,public.fixture_nested_raw TO anon,authenticated;
