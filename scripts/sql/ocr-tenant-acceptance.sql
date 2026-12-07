\set ON_ERROR_STOP on
INSERT INTO public.catalog_import_jobs(id,source_name,uploaded_by,organization_id,import_kind,status,total_rows)
SELECT ('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'fixture',
 '11111111-1111-4111-8111-111111111111'::uuid,
 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,
 CASE WHEN n=5 THEN 'sbdma' ELSE 'invoice_ocr' END,'analyzed'::public.catalog_import_status,1
FROM generate_series(1,7) n WHERE n<>6;
INSERT INTO public.catalog_import_jobs(id,source_name,uploaded_by,organization_id,import_kind,status,total_rows)
VALUES ('20000000-0000-4000-8000-000000000001','foreign','22222222-2222-4222-8222-222222222222','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','invoice_ocr','analyzed',1);
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
SELECT id,0,CASE WHEN id='10000000-0000-4000-8000-000000000003' THEN '{"_quantity":"1.1234","_unit_cost":"2"}'::jsonb
 ELSE '{"_quantity":"2.500","_unit_cost":"3.1250","_expiry_date":"2028-01-15","_batch_no":"B-1"}'::jsonb END,
 CASE WHEN id='10000000-0000-4000-8000-000000000004' THEN 'new'::public.catalog_import_decision ELSE 'matched'::public.catalog_import_decision END,
 CASE WHEN id='10000000-0000-4000-8000-000000000002' OR organization_id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' THEN 'bbbbbbbb-0000-4000-8000-000000000001'::uuid ELSE 'aaaaaaaa-0000-4000-8000-000000000001'::uuid END
FROM public.catalog_import_jobs;
DO $$ BEGIN
 IF has_table_privilege('authenticated','public.catalog_import_jobs','INSERT')
 OR has_table_privilege('authenticated','public.catalog_import_rows','UPDATE')
 OR has_table_privilege('anon','public.catalog_import_jobs','SELECT')
 OR has_function_privilege('authenticated','public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text)','EXECUTE')
 OR has_function_privilege('anon','public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text)','EXECUTE')
 OR NOT has_function_privilege('service_role','public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text)','EXECUTE')
 THEN RAISE EXCEPTION 'ACL failed'; END IF; RAISE NOTICE 'PASS ACL';
END $$;
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
DO $$ BEGIN IF (SELECT count(*) FROM public.catalog_import_jobs)<>6 OR (SELECT count(*) FROM public.catalog_import_rows)<>6
 OR EXISTS(SELECT 1 FROM public.catalog_import_jobs WHERE id IN ('10000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000001'))
 THEN RAISE EXCEPTION 'Tenant or legacy isolation failed'; END IF; RAISE NOTICE 'PASS owner tenant and legacy quarantine'; END $$;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
DO $$ BEGIN IF (SELECT count(*) FROM public.catalog_import_jobs)<>1 OR (SELECT count(*) FROM public.catalog_import_rows)<>1 THEN RAISE EXCEPTION 'Second tenant isolation failed'; END IF; RAISE NOTICE 'PASS second tenant'; END $$;
RESET ROLE;
CREATE FUNCTION public.synthetic_ocr_call(p_job uuid,p_supplier uuid DEFAULT 'aaaaaaaa-0000-4000-8000-000000000002',p_warehouse uuid DEFAULT 'aaaaaaaa-0000-4000-8000-000000000003',p_currency text DEFAULT 'YER') RETURNS jsonb LANGUAGE sql AS $$
 SELECT public.create_ocr_purchase_draft_candidate('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',p_job,p_supplier,p_warehouse,p_currency,NULL)
$$;
REVOKE ALL ON FUNCTION public.synthetic_ocr_call(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.synthetic_ocr_call(uuid,uuid,uuid,text) TO service_role;
SET ROLE service_role;
DO $$ DECLARE first_result jsonb; retry jsonb; rejected boolean; n integer; expected text; BEGIN
 first_result:=public.synthetic_ocr_call('10000000-0000-4000-8000-000000000001');
 retry:=public.synthetic_ocr_call('10000000-0000-4000-8000-000000000001');
 IF first_result->>'poId' IS DISTINCT FROM retry->>'poId' OR retry->>'reused'<>'true'
 OR (SELECT count(*) FROM public.purchase_orders)<>1 OR (SELECT total_amount FROM public.purchase_orders LIMIT 1)<>7.8125
 OR (SELECT count(*) FROM public.purchase_order_lines)<>1 THEN RAISE EXCEPTION 'Exact decimal or retry failed'; END IF;
 RAISE NOTICE 'PASS exact decimal and retry';
 FOR n IN 2..6 LOOP
   rejected:=false; expected:=CASE WHEN n IN (2,5,6) THEN '42501' ELSE '22023' END;
   BEGIN PERFORM public.synthetic_ocr_call(('10000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid);
   EXCEPTION WHEN OTHERS THEN IF SQLSTATE<>expected THEN RAISE; END IF; rejected:=true; END;
   IF NOT rejected THEN RAISE EXCEPTION 'Unsafe fixture accepted %',n; END IF; RAISE NOTICE 'PASS reject fixture %',n;
 END LOOP;
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('20000000-0000-4000-8000-000000000001'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Foreign job accepted'; END IF;
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000007','bbbbbbbb-0000-4000-8000-000000000002'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Foreign supplier accepted'; END IF;
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000007','aaaaaaaa-0000-4000-8000-000000000002','bbbbbbbb-0000-4000-8000-000000000003'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Foreign warehouse accepted'; END IF;
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000001','aaaaaaaa-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000003','USD'); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Changed retry accepted'; END IF;
 IF (SELECT count(*) FROM public.purchase_orders)<>1 THEN RAISE EXCEPTION 'Unexpected PO'; END IF;
 RAISE NOTICE 'PASS foreign job supplier warehouse and changed retry';
END $$;
RESET ROLE;
CREATE FUNCTION public.synthetic_fail_line() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure' USING ERRCODE='23514'; END $$;
CREATE TRIGGER synthetic_fail_line BEFORE INSERT ON public.purchase_order_lines FOR EACH ROW EXECUTE FUNCTION public.synthetic_fail_line();
SET ROLE service_role;
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000007'); EXCEPTION WHEN check_violation THEN rejected:=true; END;
 IF NOT rejected OR EXISTS(SELECT 1 FROM public.purchase_orders WHERE source_ocr_job_id='10000000-0000-4000-8000-000000000007') THEN RAISE EXCEPTION 'Rollback failed'; END IF;
 RAISE NOTICE 'PASS rollback on line failure';
END $$;
RESET ROLE;
DROP TRIGGER synthetic_fail_line ON public.purchase_order_lines;
UPDATE public.organization_members SET status='inactive' WHERE user_id='11111111-1111-4111-8111-111111111111';
SET ROLE service_role;
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000007'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Revoked membership accepted'; END IF; RAISE NOTICE 'PASS revoked membership';
END $$;
RESET ROLE;
SET ROLE authenticated;
SET request.jwt.claim.sub='11111111-1111-4111-8111-111111111111';
DO $$ BEGIN IF EXISTS(SELECT 1 FROM public.catalog_import_jobs) OR EXISTS(SELECT 1 FROM public.catalog_import_rows) THEN RAISE EXCEPTION 'Revoked member can read'; END IF; RAISE NOTICE 'PASS revoked membership read'; END $$;
RESET ROLE;
UPDATE public.organization_members SET status='active' WHERE user_id='11111111-1111-4111-8111-111111111111';
