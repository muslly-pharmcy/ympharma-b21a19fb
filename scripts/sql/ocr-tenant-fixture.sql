\set ON_ERROR_STOP on
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated,service_role;
CREATE TYPE public.app_role AS ENUM ('admin','owner');
CREATE FUNCTION public.has_role(uuid,public.app_role) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.update_updated_at_column() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.updated_at=now(); RETURN NEW; END $$;
CREATE TABLE public.organizations(id uuid PRIMARY KEY);
CREATE TYPE public.org_role AS ENUM ('owner','admin','manager','employee','pharmacist','doctor','supplier_user','insurance_user','customer');
CREATE TABLE public.organization_members(user_id uuid,organization_id uuid,status text,permission text,
 role public.org_role NOT NULL DEFAULT 'admin',branch_scope uuid[] NOT NULL DEFAULT '{}',PRIMARY KEY(user_id,organization_id));
-- Model the observed permission catalog; intentionally no purchasing.write key.
CREATE TABLE public.permissions(key text PRIMARY KEY,resource text NOT NULL,action text NOT NULL,description text);
CREATE TABLE public.role_permissions(role public.org_role NOT NULL,permission_key text NOT NULL REFERENCES public.permissions(key),PRIMARY KEY(role,permission_key));
GRANT ALL ON public.permissions,public.role_permissions TO service_role;
CREATE FUNCTION public.is_org_member(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT EXISTS(SELECT 1 FROM public.organization_members WHERE organization_id=$1 AND user_id=$2 AND status='active') $$;
CREATE FUNCTION public.has_org_permission(uuid,uuid,text,uuid DEFAULT NULL) RETURNS boolean LANGUAGE sql STABLE AS $$
 SELECT EXISTS(SELECT 1 FROM public.organization_members m JOIN public.role_permissions rp ON rp.role=m.role
 WHERE m.user_id=$1 AND m.organization_id=$2 AND m.status='active' AND rp.permission_key=$3
 AND ($4 IS NULL OR cardinality(m.branch_scope)=0 OR $4=ANY(m.branch_scope)))
$$;
CREATE TABLE public.catalog_products(id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations);
CREATE TYPE public.sup_status AS ENUM ('active','inactive','suspended');
CREATE TABLE public.sup_suppliers(id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations,status public.sup_status NOT NULL DEFAULT 'active');
CREATE TABLE public.wh_warehouses(id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES public.organizations,branch_id uuid,is_active boolean NOT NULL DEFAULT true);
CREATE TYPE public.po_status AS ENUM ('draft','submitted','approved','received','cancelled');
CREATE TABLE public.purchase_orders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),organization_id uuid NOT NULL REFERENCES public.organizations,
 supplier_id uuid NOT NULL REFERENCES public.sup_suppliers,warehouse_id uuid NOT NULL REFERENCES public.wh_warehouses,
 code text NOT NULL,status public.po_status NOT NULL DEFAULT 'draft',notes text,total_amount numeric(14,4) NOT NULL DEFAULT 0,
 currency text NOT NULL DEFAULT 'SAR',created_by uuid,metadata jsonb NOT NULL DEFAULT '{}',UNIQUE(organization_id,code)
);
CREATE TABLE public.purchase_order_lines(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),po_id uuid NOT NULL REFERENCES public.purchase_orders ON DELETE CASCADE,
 product_id uuid NOT NULL REFERENCES public.catalog_products,line_no integer NOT NULL,qty_ordered numeric(14,3) NOT NULL CHECK(qty_ordered>0),
 qty_received numeric(14,3) NOT NULL DEFAULT 0,unit_cost numeric(14,4) NOT NULL DEFAULT 0,batch_no text,expiry_date date,
 metadata jsonb NOT NULL DEFAULT '{}',UNIQUE(po_id,line_no)
);
GRANT SELECT ON public.organization_members TO authenticated;
GRANT ALL ON public.organizations,public.organization_members,public.catalog_products,public.sup_suppliers,public.wh_warehouses,public.purchase_orders,public.purchase_order_lines TO service_role;
INSERT INTO auth.users VALUES ('11111111-1111-4111-8111-111111111111'),('22222222-2222-4222-8222-222222222222');
INSERT INTO public.organizations VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.organization_members VALUES
 ('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active','purchasing.write'),
 ('22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active','purchasing.write');
INSERT INTO public.catalog_products VALUES ('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-0000-4000-8000-000000000001','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.sup_suppliers VALUES ('aaaaaaaa-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-0000-4000-8000-000000000002','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
INSERT INTO public.wh_warehouses VALUES ('aaaaaaaa-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-0000-4000-8000-000000000003','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
