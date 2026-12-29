-- Extend exact Stage A isolated fixture; synthetic role/crosswalk model only.
CREATE TYPE public.org_role AS ENUM('owner','admin','manager','employee','pharmacist','doctor','supplier_user','insurance_user','customer');
CREATE TABLE public.organization_members(
 id uuid PRIMARY KEY,user_id uuid NOT NULL,organization_id uuid NOT NULL,
 role public.org_role NOT NULL,status text NOT NULL,branch_scope uuid[] NOT NULL DEFAULT '{}',
 created_at timestamptz NOT NULL,UNIQUE(user_id,organization_id)
);
CREATE TABLE public.role_permissions(role public.org_role NOT NULL,permission_key text NOT NULL,PRIMARY KEY(role,permission_key));
CREATE TABLE public.user_roles(user_id uuid NOT NULL,role text NOT NULL,PRIMARY KEY(user_id,role));
GRANT SELECT ON public.organization_members,public.role_permissions,public.user_roles TO service_role,authenticated;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY fixture_member_own ON public.organization_members FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY fixture_catalog_permissions ON public.role_permissions FOR SELECT TO authenticated USING(auth.uid() IS NOT NULL);
CREATE POLICY fixture_user_role ON public.user_roles FOR SELECT TO authenticated USING(user_id=auth.uid());
-- Membership and permission helper model matches the source semantics rather
-- than Stage A's small stub. Parameter names retain existing fixture signature.
CREATE OR REPLACE FUNCTION public.is_org_member(o uuid,u uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS
$$ SELECT EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=o AND m.user_id=u AND m.status='active') $$;
CREATE OR REPLACE FUNCTION public.has_org_permission(u uuid,o uuid,p text,b uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public AS $helper$
DECLARE v_role public.org_role;v_scope uuid[];v_ok boolean;
BEGIN
 SELECT role,branch_scope INTO v_role,v_scope FROM public.organization_members
 WHERE organization_id=o AND user_id=u AND status='active' LIMIT 1;
 IF v_role IS NULL THEN RETURN false; END IF;
 SELECT EXISTS(SELECT 1 FROM public.role_permissions WHERE role=v_role AND permission_key=p) INTO v_ok;
 IF NOT v_ok THEN RETURN false; END IF;
 IF b IS NOT NULL AND array_length(v_scope,1) IS NOT NULL THEN
   IF NOT(b=ANY(v_scope)) THEN RETURN false; END IF;
 END IF;
 RETURN true;
END $helper$;
INSERT INTO public.role_permissions VALUES
 ('owner','catalog.read'),('admin','catalog.read'),('manager','catalog.read'),('pharmacist','catalog.read'),
 ('employee','catalog.read'),('doctor','catalog.read');
-- Synthetic actor UUIDs from stable index. Product/org IDs from Stage A.
INSERT INTO public.organization_members(id,user_id,organization_id,role,status,branch_scope,created_at)
SELECT ('00000000-0000-4000-8000-'||lpad(idx::text,12,'0'))::uuid,
       ('99999999-9999-4999-8999-'||lpad(actor::text,12,'0'))::uuid,
       org::uuid,role::public.org_role,status,scope::uuid[],created::timestamptz
FROM (VALUES
 (1,1,'22222222-2222-4222-8222-222222222222','owner','active','{}','2026-01-01T00:00:00Z'),
 (2,2,'22222222-2222-4222-8222-222222222222','admin','active','{}','2026-01-01T00:00:00Z'),
 (3,3,'22222222-2222-4222-8222-222222222222','manager','active','{}','2026-01-01T00:00:00Z'),
 (4,4,'22222222-2222-4222-8222-222222222222','pharmacist','active','{}','2026-01-01T00:00:00Z'),
 (5,5,'22222222-2222-4222-8222-222222222222','employee','active','{}','2026-01-01T00:00:00Z'),
 (6,6,'22222222-2222-4222-8222-222222222222','doctor','active','{}','2026-01-01T00:00:00Z'),
 (7,7,'22222222-2222-4222-8222-222222222222','customer','active','{}','2026-01-01T00:00:00Z'),
 (8,8,'22222222-2222-4222-8222-222222222222','supplier_user','active','{}','2026-01-01T00:00:00Z'),
 (9,9,'22222222-2222-4222-8222-222222222222','insurance_user','active','{}','2026-01-01T00:00:00Z'),
 (10,10,'22222222-2222-4222-8222-222222222222','owner','inactive','{}','2026-01-01T00:00:00Z'),
 (11,11,'22222222-2222-4222-8222-222222222222','owner','active','{aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa}','2026-01-01T00:00:00Z'),
 (12,12,'22222222-2222-4222-8222-222222222222','admin','active','{aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa,bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb}','2026-01-01T00:00:00Z'),
 (13,13,'22222222-2222-4222-8222-222222222222','owner','active','{NULL}','2026-01-01T00:00:00Z'),
 (14,14,'55555555-5555-4555-8555-555555555555','owner','active','{}','2026-01-01T00:00:00Z'),
 (15,14,'22222222-2222-4222-8222-222222222222','owner','active','{}','2026-02-01T00:00:00Z'),
 (16,15,'22222222-2222-4222-8222-222222222222','owner','active','{}','2026-01-01T00:00:00Z'),
 (17,15,'55555555-5555-4555-8555-555555555555','owner','active','{}','2026-01-01T00:00:00Z'),
 (18,16,'22222222-2222-4222-8222-222222222222','owner','active','{aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa}','2026-01-01T00:00:00Z'),
 (19,16,'55555555-5555-4555-8555-555555555555','owner','active','{}','2026-02-01T00:00:00Z'),
 (20,17,'55555555-5555-4555-8555-555555555555','owner','inactive','{}','2025-01-01T00:00:00Z'),
 (21,17,'22222222-2222-4222-8222-222222222222','owner','active','{}','2026-01-01T00:00:00Z')
) AS seed(idx,actor,org,role,status,scope,created);
INSERT INTO public.user_roles VALUES
 ('99999999-9999-4999-8999-000000000005','admin'),
 ('99999999-9999-4999-8999-000000000006','superadmin'),
 ('99999999-9999-4999-8999-000000000007','admin'),
 ('99999999-9999-4999-8999-000000000099','admin');
-- TS staff/viewer labels are deliberately absent in DB enum. Probe via
-- metadata, never invent synthetic DB role grant for a nonexistent enum.
INSERT INTO public.catalog_products(id,organization_id,name_ar,status,is_public,description_ar,description_en)
VALUES ('88888888-8888-4888-8888-888888888888','22222222-2222-4222-8222-222222222222','Synthetic null raw','draft',false,NULL,NULL);
UPDATE public.catalog_products SET owner_org_id='22222222-2222-4222-8222-222222222222'
 WHERE id='33333333-3333-4333-8333-333333333333';
