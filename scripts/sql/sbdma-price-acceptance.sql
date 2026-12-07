\set ON_ERROR_STOP on
DO $$ BEGIN
 IF has_function_privilege('authenticated','public.approve_sbdma_prices_candidate(uuid,uuid,uuid,text)','EXECUTE')
 OR has_function_privilege('authenticated','public.commit_sbdma_prices_candidate(uuid,uuid,uuid)','EXECUTE')
 OR has_table_privilege('authenticated','public.sbdma_price_review_candidate','SELECT')
 THEN RAISE EXCEPTION 'Price approval ACL failure'; END IF;
 RAISE NOTICE 'PASS price approval and evidence ACL';
END $$;
SET ROLE authenticated;
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN UPDATE public.catalog_products SET sbdma_official_price=99 WHERE id='aaaaaaaa-0000-4000-8000-000000000001';
 EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Direct price update accepted'; END IF;
 RAISE NOTICE 'PASS direct browser price update denied';
END $$;
RESET ROLE;
SET ROLE service_role;
INSERT INTO public.catalog_import_jobs(id,source_name,uploaded_by,organization_id,import_kind,status,total_rows)
SELECT ('30000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,'price-fixture',
 '11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','sbdma','analyzing',
 CASE WHEN n=3 THEN 2 ELSE 1 END FROM generate_series(1,4)n;
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
SELECT id,0,CASE WHEN id='30000000-0000-4000-8000-000000000004' THEN '{"sbdma_official_price":12.345}'::jsonb ELSE '{"sbdma_official_price":12.50}'::jsonb END,
 'matched','aaaaaaaa-0000-4000-8000-000000000001' FROM public.catalog_import_jobs WHERE id::text LIKE '30000000-%';
INSERT INTO public.catalog_import_rows(job_id,row_index,payload,decision,matched_product_id)
VALUES ('30000000-0000-4000-8000-000000000003',1,'{"sbdma_official_price":25.75}','matched','aaaaaaaa-0000-4000-8000-000000000004');
UPDATE public.catalog_import_jobs SET status='analyzed',matched_count=total_rows WHERE id::text LIKE '30000000-%';
DO $$
DECLARE rejected boolean; result jsonb; evidence text:=repeat('a',64);
 u uuid:='11111111-1111-4111-8111-111111111111'; reviewer uuid:='33333333-3333-4333-8333-333333333333'; org uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 j uuid:='30000000-0000-4000-8000-000000000001';
BEGIN
 rejected:=false; BEGIN PERFORM public.commit_sbdma_prices_candidate(u,org,j); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unapproved commit accepted'; END IF;
 rejected:=false; BEGIN PERFORM public.approve_sbdma_prices_candidate(u,org,j,evidence); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Self approval accepted'; END IF;
 rejected:=false; BEGIN PERFORM public.approve_sbdma_prices_candidate(reviewer,org,j,'invalid'); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Missing evidence accepted'; END IF;
 rejected:=false; BEGIN PERFORM public.approve_sbdma_prices_candidate(reviewer,org,'30000000-0000-4000-8000-000000000004',evidence); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Excess decimal precision accepted'; END IF;
 RAISE NOTICE 'PASS approval required, independent reviewer, evidence and precision';
 PERFORM public.approve_sbdma_prices_candidate(reviewer,org,j,evidence);
 result:=public.commit_sbdma_prices_candidate(u,org,j);
 IF result->>'reused'<>'false' OR (SELECT sbdma_official_price FROM public.catalog_products WHERE id='aaaaaaaa-0000-4000-8000-000000000001')<>12.50 THEN RAISE EXCEPTION 'Price commit incorrect'; END IF;
 result:=public.commit_sbdma_prices_candidate(u,org,j);
 IF result->>'reused'<>'true' OR (SELECT count(*) FROM public.sbdma_price_review_lines_candidate WHERE job_id=j)<>1 THEN RAISE EXCEPTION 'Price commit retry failure'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.sbdma_price_review_lines_candidate WHERE job_id=j AND before_price=10 AND approved_price=12.50) THEN RAISE EXCEPTION 'Price provenance missing'; END IF;
 RAISE NOTICE 'PASS price commit, audit before/after and idempotent retry';
 j:='30000000-0000-4000-8000-000000000002';
 PERFORM public.approve_sbdma_prices_candidate(reviewer,org,j,evidence);
 UPDATE public.catalog_products SET sbdma_official_price=13 WHERE id='aaaaaaaa-0000-4000-8000-000000000001';
 rejected:=false; BEGIN PERFORM public.commit_sbdma_prices_candidate(u,org,j); EXCEPTION WHEN serialization_failure THEN rejected:=true; END;
 IF NOT rejected OR (SELECT status FROM public.catalog_import_jobs WHERE id=j)<>'analyzed' THEN RAISE EXCEPTION 'Stale review accepted'; END IF;
 RAISE NOTICE 'PASS stale price approval rejected';
 PERFORM public.approve_sbdma_prices_candidate(reviewer,org,'30000000-0000-4000-8000-000000000003',evidence);
END $$;
RESET ROLE;
CREATE FUNCTION public.synthetic_reject_price_line() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN IF NEW.id='aaaaaaaa-0000-4000-8000-000000000004' THEN RAISE EXCEPTION 'fixture price line failed' USING ERRCODE='23514'; END IF; RETURN NEW; END $$;
CREATE TRIGGER synthetic_reject_price_line BEFORE UPDATE ON public.catalog_products FOR EACH ROW EXECUTE FUNCTION public.synthetic_reject_price_line();
SET ROLE service_role;
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN PERFORM public.commit_sbdma_prices_candidate('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','30000000-0000-4000-8000-000000000003');
 EXCEPTION WHEN check_violation THEN rejected:=true; END;
 IF NOT rejected OR (SELECT sbdma_official_price FROM public.catalog_products WHERE id='aaaaaaaa-0000-4000-8000-000000000001')<>13
 OR (SELECT sbdma_official_price FROM public.catalog_products WHERE id='aaaaaaaa-0000-4000-8000-000000000004')<>20
 OR EXISTS(SELECT 1 FROM public.catalog_import_rows WHERE job_id='30000000-0000-4000-8000-000000000003' AND applied)
 OR (SELECT status FROM public.catalog_import_jobs WHERE id='30000000-0000-4000-8000-000000000003')<>'analyzed'
 THEN RAISE EXCEPTION 'Atomic price rollback failed'; END IF;
 RAISE NOTICE 'PASS all-or-nothing price rollback';
END $$;
RESET ROLE;
DROP TRIGGER synthetic_reject_price_line ON public.catalog_products;
