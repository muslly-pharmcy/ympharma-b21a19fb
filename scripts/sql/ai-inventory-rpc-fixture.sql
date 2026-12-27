-- Only in a disposable, disconnected QA database. Fixture schema must be empty.
DO $$BEGIN IF to_regclass('public.organization_members') IS NOT NULL OR to_regclass('public.catalog_products') IS NOT NULL OR to_regclass('public.inv_stock_batches') IS NOT NULL THEN RAISE EXCEPTION 'NOT AN EMPTY FIXTURE';END IF;END$$;
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE TABLE public.organization_members(organization_id uuid,user_id uuid,role text NOT NULL,status text NOT NULL,branch_scope uuid[] NOT NULL,unique(organization_id,user_id));
CREATE TABLE public.user_roles(user_id uuid,role text NOT NULL);
CREATE TABLE public.branches(id uuid PRIMARY KEY,organization_id uuid,is_active boolean NOT NULL DEFAULT true);
CREATE TABLE public.wh_warehouses(id uuid PRIMARY KEY,organization_id uuid NOT NULL,branch_id uuid REFERENCES public.branches(id));
CREATE TABLE public.catalog_products(id uuid PRIMARY KEY,organization_id uuid,name_ar text NOT NULL,name_en text,barcode text,store_code text,supplier_name_text text,generic_name text,brand text,status text NOT NULL,is_public boolean NOT NULL);
CREATE TABLE public.inv_stock_batches(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL,warehouse_id uuid NOT NULL REFERENCES public.wh_warehouses(id),product_id uuid NOT NULL REFERENCES public.catalog_products(id),qty_on_hand numeric(14,3) NOT NULL CHECK(qty_on_hand>=0));
CREATE INDEX ON public.inv_stock_batches(organization_id);
CREATE INDEX ON public.inv_stock_batches(warehouse_id,product_id);
GRANT SELECT ON public.organization_members,public.user_roles,public.branches,public.wh_warehouses,public.catalog_products,public.inv_stock_batches TO service_role;
-- a=1,b=2, scoped actor=3, owner=4, customer=5, branch=8, other_branch=9
INSERT INTO public.organization_members VALUES
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','pharmacist','active',ARRAY['00000000-0000-4000-8000-000000000008'::uuid]),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','owner','active','{}'),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000005','customer','active','{}');
INSERT INTO public.branches VALUES ('00000000-0000-4000-8000-000000000008','00000000-0000-4000-8000-000000000001',true),('00000000-0000-4000-8000-000000000009','00000000-0000-4000-8000-000000000001',true),('00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000002',true);
INSERT INTO public.wh_warehouses VALUES
('00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000008'),
('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000009'),
('00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000008');
INSERT INTO public.catalog_products VALUES
('00000000-0000-4000-8000-000000000020','00000000-0000-4000-8000-000000000001','fixture local',null,'local','local-code','local supplier','local generic','local brand','draft',false),
('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000002','fixture shared',null,'shared','private-code','private supplier','private generic','private brand','approved',true),
('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000002','fixture private',null,'private','hidden-code','hidden supplier',null,null,'draft',false),
('00000000-0000-4000-8000-000000000023','00000000-0000-4000-8000-000000000001','fixture zero',null,'zero',null,null,null,null,'draft',false),
('00000000-0000-4000-8000-000000000024','00000000-0000-4000-8000-000000000001','fixture untracked',null,'untracked',null,null,null,null,'draft',false);
INSERT INTO public.inv_stock_batches(organization_id,warehouse_id,product_id,qty_on_hand)
SELECT '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000020',0.125 FROM generate_series(1,100000);
INSERT INTO public.inv_stock_batches(organization_id,warehouse_id,product_id,qty_on_hand) VALUES
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000020',5),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000020',99),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000021',3),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000022',7),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010','00000000-0000-4000-8000-000000000023',0);
INSERT INTO public.catalog_products(id,organization_id,name_ar,status,is_public)
SELECT gen_random_uuid(),'00000000-0000-4000-8000-000000000001','bulk product '||lpad(n::text,5,'0'),'approved',true FROM generate_series(1,15000) n;
INSERT INTO public.inv_stock_batches(organization_id,warehouse_id,product_id,qty_on_hand)
SELECT '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000010',id,1 FROM public.catalog_products WHERE name_ar LIKE 'bulk product %';
-- Minimal actual catalog columns for the existing server agent projection.
ALTER TABLE public.catalog_products ADD COLUMN manufacturer text,
ADD COLUMN dosage_form text,ADD COLUMN strength text,ADD COLUMN active_ingredients jsonb,
ADD COLUMN description_ar text,ADD COLUMN sbdma_official_price numeric,
ADD COLUMN requires_prescription boolean DEFAULT false,
ADD COLUMN agent_name text,ADD COLUMN manufacturer_country text,ADD COLUMN category_id uuid;
ALTER TABLE public.inv_stock_batches ADD COLUMN qty_reserved numeric(14,3) NOT NULL DEFAULT 0,
ADD COLUMN expiry_date date, ADD COLUMN batch_no text;
UPDATE public.inv_stock_batches SET expiry_date=current_date+30,batch_no='fixture';


-- Relationship integrity regressions: individually valid FKs, invalid tenant pairing.
INSERT INTO public.wh_warehouses VALUES
('00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000013'),
('00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000001',NULL);
INSERT INTO public.catalog_products(id,organization_id,name_ar,status,is_public) VALUES
('00000000-0000-4000-8000-000000000025','00000000-0000-4000-8000-000000000002','corrupt-only reference','approved',true),
('00000000-0000-4000-8000-000000000026',NULL,'central shared reference','approved',true);
INSERT INTO public.inv_stock_batches(organization_id,warehouse_id,product_id,qty_on_hand,expiry_date) VALUES
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000020',71,current_date+30),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000014','00000000-0000-4000-8000-000000000025',81,current_date+30),
('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000015','00000000-0000-4000-8000-000000000026',13,current_date+30);
