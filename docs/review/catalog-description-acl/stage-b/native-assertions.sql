-- Run only after exact guarded review function creation, before original rollback.
DO $metadata$
DECLARE f oid := 'public.catalog_staff_description_review_v1(uuid,uuid,uuid)'::regprocedure;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_proc p JOIN pg_roles r ON r.oid=p.proowner WHERE p.oid=f
 AND r.rolname='postgres' AND NOT p.prosecdef AND p.provolatile='s'
 AND p.proconfig=ARRAY['search_path=""']::text[]) THEN RAISE EXCEPTION 'owner/invoker/search_path drift'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p CROSS JOIN LATERAL aclexplode(coalesce(p.proacl,acldefault('f',p.proowner))) e
 WHERE p.oid=f AND e.grantee=0 AND e.privilege_type='EXECUTE') THEN RAISE EXCEPTION 'PUBLIC execute survived'; END IF;
 IF pg_has_role('anon','service_role','MEMBER') OR pg_has_role('authenticated','service_role','MEMBER')
 OR NOT has_column_privilege('service_role','public.organization_members','created_at','SELECT')
 OR NOT has_column_privilege('service_role','public.organization_members','branch_scope','SELECT')
 OR NOT has_column_privilege('service_role','public.organization_members','organization_id','SELECT')
 OR NOT has_column_privilege('service_role','public.organization_members','user_id','SELECT')
 OR NOT has_column_privilege('service_role','public.organization_members','role','SELECT')
 OR NOT has_column_privilege('service_role','public.organization_members','status','SELECT')
 OR NOT has_column_privilege('service_role','public.role_permissions','role','SELECT')
 OR NOT has_column_privilege('service_role','public.role_permissions','permission_key','SELECT')
 OR NOT has_column_privilege('service_role','public.catalog_products','id','SELECT')
 OR NOT has_column_privilege('service_role','public.catalog_products','organization_id','SELECT')
 OR NOT has_column_privilege('service_role','public.catalog_products','description_ar','SELECT')
 OR NOT has_column_privilege('service_role','public.catalog_products','description_en','SELECT')
 OR NOT has_function_privilege('service_role','public.has_org_permission(uuid,uuid,text,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'effective role/read grant drift'; END IF;
 IF EXISTS(SELECT 1 FROM pg_enum WHERE enumtypid='public.org_role'::regtype AND enumlabel IN('staff','viewer'))
 THEN RAISE EXCEPTION 'fixture role enum mismatch'; END IF;
END $metadata$;

SET LOCAL ROLE anon;
DO $test$ BEGIN
 BEGIN
  PERFORM * FROM public.catalog_staff_description_review_v1(
   '99999999-9999-4999-8999-000000000001','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111');
  RAISE EXCEPTION 'anon execute unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;
SET LOCAL ROLE authenticated;
DO $test$ BEGIN
 BEGIN
  PERFORM * FROM public.catalog_staff_description_review_v1(
   '99999999-9999-4999-8999-000000000001','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111');
  RAISE EXCEPTION 'authenticated execute unexpectedly allowed';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $test$;
RESET ROLE;

SET LOCAL ROLE service_role;
DO $test$
DECLARE i integer;actor uuid;org constant uuid:='22222222-2222-4222-8222-222222222222';
        own constant uuid:='11111111-1111-4111-8111-111111111111';
        received record; cnt integer;
BEGIN
 FOREACH i IN ARRAY ARRAY[1,2,3,4,17] LOOP
  actor:=('99999999-9999-4999-8999-'||lpad(i::text,12,'0'))::uuid;
  SELECT count(*) INTO cnt FROM public.catalog_staff_description_review_v1(actor,org,own);
  IF cnt<>1 THEN RAISE EXCEPTION 'eligible exact actor not admitted'; END IF;
  SELECT * INTO received FROM public.catalog_staff_description_review_v1(actor,org,own);
  IF received.product_id<>own OR received.organization_id<>org OR received.description_ar IS DISTINCT FROM 'SYNTH-RAW-AR'
  OR received.description_en IS DISTINCT FROM 'SYNTH-RAW-EN' THEN RAISE EXCEPTION 'raw receipt mismatch'; END IF;
  IF EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,'33333333-3333-4333-8333-333333333333'))
  OR EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,'66666666-6666-4666-8666-666666666666'))
  OR EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,'55555555-5555-4555-8555-555555555555',own))
  OR EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,'dddddddd-dddd-4ddd-8ddd-dddddddddddd'))
  THEN RAISE EXCEPTION 'foreign/global/mismatched/unknown raw exposed'; END IF;
 END LOOP;
 FOREACH i IN ARRAY ARRAY[5,6,7,8,9,10,11,12,13,14,15,16,99] LOOP
  actor:=('99999999-9999-4999-8999-'||lpad(i::text,12,'0'))::uuid;
  IF EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,own)) THEN
   RAISE EXCEPTION 'ineligible role/scope/membership/selection exposed';
  END IF;
 END LOOP;
 actor:='99999999-9999-4999-8999-000000000001';
 IF NOT EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,'77777777-7777-4777-8777-777777777777') WHERE description_ar='SYNTH-DRAFT-AR')
 OR NOT EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,'88888888-8888-4888-8888-888888888888') WHERE description_ar IS NULL AND description_en IS NULL)
 THEN RAISE EXCEPTION 'own draft/null raw changed'; END IF;
 IF EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(NULL,org,own))
 OR EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,NULL,own))
 OR EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,org,NULL))
 THEN RAISE EXCEPTION 'null request exposed'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1('99999999-9999-4999-8999-000000000014','55555555-5555-4555-8555-555555555555','33333333-3333-4333-8333-333333333333'))
 OR EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1('99999999-9999-4999-8999-000000000016','55555555-5555-4555-8555-555555555555','33333333-3333-4333-8333-333333333333'))
 THEN RAISE EXCEPTION 'earliest membership semantics drift'; END IF;
END $test$;
RESET ROLE;

-- Fixture changes in this rollback transaction test newly revoked permission,
-- inactive membership, scope drift and moved product. No production mutations.
DELETE FROM public.role_permissions WHERE role='owner' AND permission_key='catalog.read';
UPDATE public.organization_members SET status='inactive' WHERE user_id='99999999-9999-4999-8999-000000000002';
ALTER TABLE public.organization_members ALTER COLUMN branch_scope DROP NOT NULL;
UPDATE public.organization_members SET branch_scope=NULL WHERE user_id='99999999-9999-4999-8999-000000000003';
ALTER TABLE public.organization_members ALTER COLUMN created_at DROP NOT NULL;
UPDATE public.organization_members SET created_at=NULL WHERE user_id='99999999-9999-4999-8999-000000000004';
SET LOCAL ROLE service_role;
DO $test$
DECLARE i integer; actor uuid;
BEGIN
 FOREACH i IN ARRAY ARRAY[1,2,3,4] LOOP
 actor:=('99999999-9999-4999-8999-'||lpad(i::text,12,'0'))::uuid;
 IF EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(actor,'22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111')) THEN
 RAISE EXCEPTION 'revoked/invalid membership exposed'; END IF;
 END LOOP;
END $test$;
RESET ROLE;

-- Restore owner permission so the accidental grant cannot pass trivially
-- because the tested actor lost catalog.read in the prior denial case.
INSERT INTO public.role_permissions VALUES ('owner','catalog.read');
-- Simulate accidental function EXECUTE grant: current_user guard must hold.
GRANT EXECUTE ON FUNCTION public.catalog_staff_description_review_v1(uuid,uuid,uuid) TO authenticated;
SET LOCAL ROLE authenticated;
DO $test$ BEGIN
 PERFORM set_config('request.jwt.claim.sub','99999999-9999-4999-8999-000000000017',true);
 IF EXISTS(SELECT 1 FROM public.catalog_staff_description_review_v1(
 '99999999-9999-4999-8999-000000000017','22222222-2222-4222-8222-222222222222','11111111-1111-4111-8111-111111111111'))
 THEN RAISE EXCEPTION 'current_user guard failed'; END IF;
END $test$;
RESET ROLE;
REVOKE EXECUTE ON FUNCTION public.catalog_staff_description_review_v1(uuid,uuid,uuid) FROM authenticated;
