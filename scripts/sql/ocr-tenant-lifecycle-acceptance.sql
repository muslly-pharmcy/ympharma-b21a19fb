\set ON_ERROR_STOP on
INSERT INTO public.organization_members VALUES
 ('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','active','purchasing.write');
SET ROLE service_role;
INSERT INTO public.catalog_import_jobs(id,source_name,uploaded_by,organization_id,import_kind,status,total_rows)
VALUES
 ('10000000-0000-4000-8000-000000000008','ocr-fixture','11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','invoice_ocr','analyzing',2),
 ('10000000-0000-4000-8000-000000000009','price-fixture','11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','sbdma','analyzing',1);
DO $$
DECLARE rejected boolean; stmt text; expected text;
BEGIN
 FOR stmt,expected IN VALUES
  ('INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id) VALUES (''10000000-0000-4000-8000-000000000008'',0,''{}'',''matched'',''bbbbbbbb-0000-4000-8000-000000000001'')','42501'),
  ('INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision) VALUES (''10000000-0000-4000-8000-000000000008'',0,''{"sbdma_official_price":12}'',''new'')','22023'),
  ('INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,candidate_ids) VALUES (''10000000-0000-4000-8000-000000000008'',0,''{}'',''ambiguous'',ARRAY[''bbbbbbbb-0000-4000-8000-000000000001''::uuid])','42501'),
  ('INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision) VALUES (''10000000-0000-4000-8000-000000000009'',0,''{"_quantity":1}'',''new'')','22023'),
  ('UPDATE public.catalog_import_jobs SET organization_id=''aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'',import_kind=''invoice_ocr'' WHERE id=''10000000-0000-4000-8000-000000000006''','42501')
 LOOP
  rejected:=false; BEGIN EXECUTE stmt; EXCEPTION WHEN OTHERS THEN IF SQLSTATE<>expected THEN RAISE; END IF; rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Forbidden operation accepted'; END IF;
 END LOOP;
 RAISE NOTICE 'PASS source type separation, foreign product/candidate, legacy binding';
END $$;
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
VALUES ('10000000-0000-4000-8000-000000000008',0,'{"_quantity":"2","_unit_cost":"3"}','matched','aaaaaaaa-0000-4000-8000-000000000001');
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision) VALUES ('10000000-0000-4000-8000-000000000008',0,'{}','new'); EXCEPTION WHEN unique_violation THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Duplicate row accepted'; END IF;
 rejected:=false;
 BEGIN UPDATE public.catalog_import_jobs SET status='analyzed',matched_count=1 WHERE id='10000000-0000-4000-8000-000000000008'; EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Incomplete job finalized'; END IF;
 RAISE NOTICE 'PASS duplicate and incomplete finalization rejection';
END $$;
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
VALUES ('10000000-0000-4000-8000-000000000008',1,'{"_quantity":"0.500","_unit_cost":"1.2500"}','matched','aaaaaaaa-0000-4000-8000-000000000001');
UPDATE public.catalog_import_jobs SET status='analyzed',matched_count=2 WHERE id='10000000-0000-4000-8000-000000000008';
DO $$ DECLARE rejected boolean; stmt text; BEGIN
 FOR stmt IN VALUES
  ('UPDATE public.catalog_import_rows SET payload=''{}'' WHERE job_id=''10000000-0000-4000-8000-000000000008'''),
  ('DELETE FROM public.catalog_import_rows WHERE job_id=''10000000-0000-4000-8000-000000000008'''),
  ('UPDATE public.catalog_import_jobs SET status=''analyzing'' WHERE id=''10000000-0000-4000-8000-000000000008'''),
  ('UPDATE public.catalog_import_jobs SET import_kind=''sbdma'' WHERE id=''10000000-0000-4000-8000-000000000008'''),
  ('UPDATE public.catalog_import_jobs SET uploaded_by=''22222222-2222-4222-8222-222222222222'' WHERE id=''10000000-0000-4000-8000-000000000008'''),
  ('DELETE FROM public.catalog_import_jobs WHERE id=''10000000-0000-4000-8000-000000000008''')
 LOOP
  rejected:=false; BEGIN EXECUTE stmt; EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
  IF NOT rejected THEN RAISE EXCEPTION 'Analyzed provenance mutated'; END IF;
 END LOOP;
 RAISE NOTICE 'PASS analyzed row and job immutability';
END $$;
DO $$ DECLARE result jsonb; rejected boolean:=false; BEGIN
 result:=public.synthetic_ocr_call('10000000-0000-4000-8000-000000000008');
 IF (result->>'linesCreated')::int<>2 OR (SELECT total_amount FROM public.purchase_orders WHERE id=(result->>'poId')::uuid)<>6.6250 THEN RAISE EXCEPTION 'Two-line total failed'; END IF;
 BEGIN PERFORM public.create_ocr_purchase_draft_candidate('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','10000000-0000-4000-8000-000000000008','aaaaaaaa-0000-4000-8000-000000000002','aaaaaaaa-0000-4000-8000-000000000003','YER',NULL); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Same-org foreign uploader accepted'; END IF;
 RAISE NOTICE 'PASS two-line exact total and same-org uploader rejection';
END $$;
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision) VALUES
 ('10000000-0000-4000-8000-000000000009',0,'{"name_ar":"fixture","sbdma_official_price":12}','new');
UPDATE public.catalog_import_jobs SET status='analyzed',new_count=1 WHERE id='10000000-0000-4000-8000-000000000009';
UPDATE public.catalog_import_jobs SET status='committing' WHERE id='10000000-0000-4000-8000-000000000009';
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN UPDATE public.catalog_import_rows SET payload='{}' WHERE job_id='10000000-0000-4000-8000-000000000009'; EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Price payload changed during commit'; END IF;
 UPDATE public.catalog_import_rows SET applied=true,reason='fixture result' WHERE job_id='10000000-0000-4000-8000-000000000009';
 IF NOT EXISTS(SELECT 1 FROM public.catalog_import_rows WHERE job_id='10000000-0000-4000-8000-000000000009' AND applied) THEN RAISE EXCEPTION 'Result update rejected'; END IF;
 RAISE NOTICE 'PASS SBDMA provenance remains immutable during commit';
END $$;
RESET ROLE;
SET ROLE authenticated;
SET request.jwt.claim.sub='22222222-2222-4222-8222-222222222222';
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM public.catalog_import_jobs WHERE id='10000000-0000-4000-8000-000000000008') OR
 EXISTS(SELECT 1 FROM public.catalog_import_rows WHERE job_id='10000000-0000-4000-8000-000000000008') THEN
   RAISE EXCEPTION 'Same organization leaked another uploader';
 END IF;
 RAISE NOTICE 'PASS same-organization foreign uploader read denied';
END $$;
RESET ROLE;
