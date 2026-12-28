-- Synthetic isolated Stage D only; subset of stock and cart schema.
\set ON_ERROR_STOP on
DO $guard$
BEGIN
 IF current_database() <> 'catalog_acl_lab_http' OR inet_server_addr() IS NOT NULL
 OR inet_client_addr() IS NOT NULL OR current_setting('catalog_acl.fixture_id',true)
 IS DISTINCT FROM 'isolated-synthetic-catalog-acl-stage-c-v1' THEN
 RAISE EXCEPTION 'isolated socket fixture required'; END IF;
END $guard$;
-- Model the recorded inventory read policy from 20260714144749 (ff2a65bd).
-- Branch/quantity/reservation/expiry fields are synthetic controls, not a claim
-- the exact deployed stock schema or every effective policy has been recovered.
CREATE TABLE public.inv_stock_batches (
 id uuid PRIMARY KEY, organization_id uuid NOT NULL, warehouse_id uuid NOT NULL,
 product_id uuid NOT NULL REFERENCES public.catalog_products(id),
 qty_on_hand numeric(14,3) NOT NULL, qty_reserved numeric(14,3) NOT NULL,
 expiry_date date, CHECK(qty_on_hand>=qty_reserved AND qty_reserved>=0)
);
CREATE TABLE public.fixture_warehouse_branches (
 warehouse_id uuid PRIMARY KEY,organization_id uuid NOT NULL,branch_id uuid NOT NULL
);
ALTER TABLE public.inv_stock_batches ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.inv_stock_batches TO authenticated;
GRANT ALL ON public.inv_stock_batches TO service_role;
CREATE POLICY "inv_stock_batches_read" ON public.inv_stock_batches FOR SELECT TO authenticated
 USING(public.is_org_member(organization_id,auth.uid()));
INSERT INTO public.fixture_warehouse_branches VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','55555555-5555-4555-8555-555555555555','cccccccc-cccc-4ccc-8ccc-cccccccccccc');
INSERT INTO public.inv_stock_batches VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01','22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111',5.250,2.125,'2099-01-01'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02','22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','11111111-1111-4111-8111-111111111111',7.500,0,'2099-01-01'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa03','22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111',3,0,'2000-01-01'),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa04','55555555-5555-4555-8555-555555555555','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','33333333-3333-4333-8333-333333333333',10.750,0,'2099-01-01'),
 -- Deliberately mismatched product-org attribution; view must not count this.
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa05','55555555-5555-4555-8555-555555555555','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','11111111-1111-4111-8111-111111111111',99,0,'2099-01-01');
UPDATE public.catalog_products SET supplier_name_text='SYNTH-SUPPLIER-A',owner_org_id='22222222-2222-4222-8222-222222222222'
 WHERE id='11111111-1111-4111-8111-111111111111';
UPDATE public.catalog_products SET supplier_name_text='SYNTH-SUPPLIER-B' WHERE id='33333333-3333-4333-8333-333333333333';
-- Exact source-shaped FK, columns and owner read policy from cart migration
-- 20260720232503 (478bc241), no auth.users FK fixture or write policy.
CREATE TABLE public.cart_items(
 id uuid PRIMARY KEY,user_id uuid NOT NULL,product_id uuid NOT NULL REFERENCES public.catalog_products(id),
 quantity integer NOT NULL CHECK(quantity>0 AND quantity<=99),
 added_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(user_id,product_id)
);
GRANT SELECT ON public.cart_items TO authenticated;
GRANT ALL ON public.cart_items TO service_role;
ALTER TABLE public.cart_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cart_items_owner_select" ON public.cart_items FOR SELECT TO authenticated USING(auth.uid()=user_id);
INSERT INTO public.cart_items(id,user_id,product_id,quantity) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaab01','99999999-9999-4999-8999-000000000001','11111111-1111-4111-8111-111111111111',2),
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaab02','99999999-9999-4999-8999-000000000002','11111111-1111-4111-8111-111111111111',3);
