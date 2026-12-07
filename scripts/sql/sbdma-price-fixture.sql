\set ON_ERROR_STOP on
-- Extensions of the existing disposable OCR fixture, not a copy of production.
ALTER TABLE public.catalog_products ADD COLUMN sbdma_official_price numeric(10,2), ADD COLUMN status text NOT NULL DEFAULT 'approved';
GRANT SELECT,INSERT,UPDATE ON public.catalog_products TO authenticated;
INSERT INTO public.permissions(key,resource,action) VALUES ('catalog.write','catalog','write'),('catalog.verify','catalog','verify');
INSERT INTO public.role_permissions(role,permission_key) VALUES ('owner','catalog.write'),('owner','catalog.verify'),('admin','catalog.write'),('admin','catalog.verify'),('manager','catalog.write');
INSERT INTO auth.users VALUES ('33333333-3333-4333-8333-333333333333');
INSERT INTO public.organization_members(user_id,organization_id,status,permission,role,branch_scope)
VALUES ('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active','catalog.verify','owner','{}');
UPDATE public.organization_members SET branch_scope='{}' WHERE user_id='11111111-1111-4111-8111-111111111111';
UPDATE public.catalog_products SET sbdma_official_price=10 WHERE id='aaaaaaaa-0000-4000-8000-000000000001';
INSERT INTO public.catalog_products(id,organization_id,sbdma_official_price)
VALUES ('aaaaaaaa-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',20);
