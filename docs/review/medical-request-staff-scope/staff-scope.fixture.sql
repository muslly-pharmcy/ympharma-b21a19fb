CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE ROLE service_role BYPASSRLS;
CREATE SCHEMA auth;
GRANT USAGE ON SCHEMA auth TO PUBLIC;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'select nullif(current_setting(''request.jwt.claim.sub'',true),'''')::uuid';
CREATE TABLE public.organizations(id uuid primary key,status text not null);
CREATE TABLE public.organization_members(id uuid default gen_random_uuid(),organization_id uuid,user_id uuid,status text,role text,branch_scope uuid[] not null default '{}');
CREATE TABLE public.medical_requests(id uuid primary key,full_name text not null,phone text not null,request_type text not null,note text,status text not null default 'new',created_at timestamptz default now(),updated_at timestamptz default now());
ALTER TABLE public.medical_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
GRANT SELECT ON public.organizations,public.organization_members TO authenticated,service_role;
GRANT ALL ON public.medical_requests TO anon,authenticated,service_role;
CREATE POLICY admins_read_requests ON public.medical_requests FOR SELECT TO authenticated USING(true);
CREATE POLICY admins_update_requests ON public.medical_requests FOR UPDATE TO authenticated USING(true) WITH CHECK(true);
CREATE POLICY anyone_can_submit_request ON public.medical_requests FOR INSERT TO anon,authenticated WITH CHECK (status='new');
CREATE POLICY own_membership ON public.organization_members FOR SELECT TO authenticated USING(user_id=auth.uid());
CREATE POLICY own_org ON public.organizations FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=organizations.id AND m.user_id=auth.uid()));
INSERT INTO public.medical_requests(id,full_name,phone,request_type)VALUES('00000000-0000-4000-8000-000000000001','legacy synthetic','sample','other');
INSERT INTO public.organizations VALUES('10000000-0000-4000-8000-000000000001','active'),('10000000-0000-4000-8000-000000000002','active');
INSERT INTO public.organization_members(organization_id,user_id,role,status,branch_scope)VALUES
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','owner','active','{}'),
('10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','admin','active','{}'),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003','admin','suspended','{}'),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000004','admin','active','{10000000-0000-4000-8000-000000000002}'),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000005','employee','active','{}'),
('10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000006','admin','active','{}');
