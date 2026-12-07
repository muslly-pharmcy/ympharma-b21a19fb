\set ON_ERROR_STOP on
DO $$ BEGIN IF has_function_privilege('authenticated','public.preview_sbdma_price_review_candidate(uuid,uuid,uuid)','EXECUTE')
 OR has_function_privilege('anon','public.preview_sbdma_price_review_candidate(uuid,uuid,uuid)','EXECUTE')
 THEN RAISE EXCEPTION 'Preview RPC leaked'; END IF; END $$;
SET ROLE service_role;
DO $$ DECLARE result jsonb; rejected boolean; j uuid:='30000000-0000-4000-8000-000000000003';
 u uuid:='11111111-1111-4111-8111-111111111111'; reviewer uuid:='33333333-3333-4333-8333-333333333333'; org uuid:='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 before_count bigint;
BEGIN
 SELECT count(*) INTO before_count FROM public.sbdma_price_review_candidate;
 result:=public.preview_sbdma_price_review_candidate(reviewer,org,j);
 IF result->>'approvalRecorded'<>'false' OR jsonb_array_length(result->'rows')<>2
 OR (result->'rows'->0->>'beforePrice')::numeric<>13 OR (result->'rows'->0->>'proposedPrice')::numeric<>12.50
 OR (SELECT count(*) FROM public.sbdma_price_review_candidate)<>before_count
 THEN RAISE EXCEPTION 'Incorrect or mutating preview'; END IF;
 rejected:=false;
 BEGIN PERFORM public.preview_sbdma_price_review_candidate(u,org,j); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Self review leaked'; END IF;
 rejected:=false;
 BEGIN PERFORM public.preview_sbdma_price_review_candidate(reviewer,'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',j); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Cross tenant preview leaked'; END IF;
 UPDATE public.catalog_products SET status='pending_review' WHERE id='aaaaaaaa-0000-4000-8000-000000000004';
 rejected:=false;
 BEGIN PERFORM public.preview_sbdma_price_review_candidate(reviewer,org,j); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unapproved product preview accepted'; END IF;
 rejected:=false;
 BEGIN PERFORM public.commit_sbdma_prices_candidate(u,org,j); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Unapproved product price commit accepted'; END IF;
 UPDATE public.catalog_products SET status='approved' WHERE id='aaaaaaaa-0000-4000-8000-000000000004';
 UPDATE public.organization_members SET status='inactive' WHERE user_id=reviewer;
 rejected:=false;
 BEGIN PERFORM public.preview_sbdma_price_review_candidate(reviewer,org,j); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'Revoked reviewer leaked'; END IF;
 RAISE NOTICE 'PASS read-only price preview, self/cross-org/revoked denial and approved product gate';
END $$;
RESET ROLE;
