\set ON_ERROR_STOP on
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.permissions WHERE key='purchasing.write')
 OR (SELECT count(*) FROM public.role_permissions WHERE permission_key='ocr.purchase.draft')<>2
 OR EXISTS(SELECT 1 FROM public.role_permissions WHERE permission_key='ocr.purchase.draft' AND role NOT IN ('owner','admin'))
 THEN RAISE EXCEPTION 'Unexpected permission expansion'; END IF;
 RAISE NOTICE 'PASS narrow permission with no activation of existing broad purchasing.write policies';
END $$;
SET ROLE service_role;
INSERT INTO public.catalog_import_jobs(id,source_name,uploaded_by,organization_id,import_kind,status,total_rows)
VALUES ('10000000-0000-4000-8000-000000000011','permission-fixture','11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','invoice_ocr','analyzing',1);
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
VALUES ('10000000-0000-4000-8000-000000000011',0,'{"_quantity":"2.500","_unit_cost":"3.1250"}','matched','aaaaaaaa-0000-4000-8000-000000000001');
UPDATE public.catalog_import_jobs SET status='analyzed',matched_count=1 WHERE id='10000000-0000-4000-8000-000000000011';
DO $$ DECLARE rejected boolean; BEGIN
 UPDATE public.organization_members SET role='pharmacist' WHERE user_id='11111111-1111-4111-8111-111111111111';
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000011'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Role without draft permission accepted'; END IF;
 UPDATE public.organization_members SET role='admin',branch_scope=ARRAY['aaaaaaaa-0000-4000-8000-000000000101'::uuid] WHERE user_id='11111111-1111-4111-8111-111111111111';
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000011'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Scoped user accessed branchless warehouse'; END IF;
 UPDATE public.wh_warehouses SET branch_id='aaaaaaaa-0000-4000-8000-000000000102' WHERE id='aaaaaaaa-0000-4000-8000-000000000003';
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000011'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Foreign branch accepted'; END IF;
 UPDATE public.wh_warehouses SET branch_id='aaaaaaaa-0000-4000-8000-000000000101',is_active=false WHERE id='aaaaaaaa-0000-4000-8000-000000000003';
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000011'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Inactive warehouse accepted'; END IF;
 UPDATE public.wh_warehouses SET is_active=true WHERE id='aaaaaaaa-0000-4000-8000-000000000003';
 UPDATE public.sup_suppliers SET status='suspended' WHERE id='aaaaaaaa-0000-4000-8000-000000000002';
 rejected:=false;
 BEGIN PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000011'); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Suspended supplier accepted'; END IF;
 UPDATE public.sup_suppliers SET status='active' WHERE id='aaaaaaaa-0000-4000-8000-000000000002';
 IF EXISTS(SELECT 1 FROM public.purchase_orders WHERE source_ocr_job_id='10000000-0000-4000-8000-000000000011') THEN RAISE EXCEPTION 'Rejected request created order'; END IF;
 PERFORM public.synthetic_ocr_call('10000000-0000-4000-8000-000000000011');
 IF NOT EXISTS(SELECT 1 FROM public.purchase_orders WHERE source_ocr_job_id='10000000-0000-4000-8000-000000000011' AND total_amount=7.8125) THEN RAISE EXCEPTION 'Scoped valid draft failed'; END IF;
 RAISE NOTICE 'PASS role, branchless, foreign branch, inactive warehouse, suspended supplier, valid scoped draft';
END $$;
RESET ROLE;
