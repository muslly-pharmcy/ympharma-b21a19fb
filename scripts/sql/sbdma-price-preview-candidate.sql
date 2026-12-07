-- Read-only reviewer view, isolated candidate only. No approval or commit.
BEGIN;
CREATE FUNCTION public.preview_sbdma_price_review_candidate(p_reviewer uuid,p_org uuid,p_job uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE j public.catalog_import_jobs%ROWTYPE; r record; p record; items jsonb:='[]'::jsonb;
 n integer:=0; seen uuid[]:='{}'; proposed numeric;
BEGIN
 PERFORM public.require_sbdma_actor_candidate(p_reviewer,p_org,'catalog.verify');
 SELECT * INTO j FROM public.catalog_import_jobs WHERE id=p_job FOR SHARE;
 IF NOT FOUND OR j.organization_id IS DISTINCT FROM p_org OR j.import_kind<>'sbdma'
 OR j.status<>'analyzed' OR NOT j.dry_run OR j.uploaded_by IS NULL OR j.uploaded_by=p_reviewer THEN
  RAISE EXCEPTION 'Review unavailable' USING ERRCODE='42501';
 END IF;
 PERFORM public.require_sbdma_actor_candidate(j.uploaded_by,p_org,'catalog.write');
 IF j.total_rows NOT BETWEEN 1 AND 5000 OR j.matched_count<>j.total_rows THEN
  RAISE EXCEPTION 'Incomplete review batch' USING ERRCODE='22023';
 END IF;
 FOR r IN SELECT * FROM public.catalog_import_rows WHERE job_id=p_job ORDER BY matched_product_id,id FOR SHARE LOOP
  IF r.decision<>'matched' OR r.matched_product_id IS NULL OR r.applied OR r.matched_product_id=ANY(seen)
  OR r.payload->>'sbdma_official_price' IS NULL OR r.payload->>'sbdma_official_price' !~ '^(0|[1-9][0-9]{0,7})([.][0-9]{1,2})?$'
  THEN RAISE EXCEPTION 'Invalid review row' USING ERRCODE='22023'; END IF;
  proposed:=(r.payload->>'sbdma_official_price')::numeric;
  IF proposed<=0 THEN RAISE EXCEPTION 'Invalid price' USING ERRCODE='22023'; END IF;
  SELECT id,sbdma_official_price INTO p FROM public.catalog_products
  WHERE id=r.matched_product_id AND organization_id=p_org AND status='approved' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Product unavailable for review' USING ERRCODE='42501'; END IF;
  items:=items||jsonb_build_array(jsonb_build_object('rowId',r.id,'productId',p.id,
  'rowIndex',r.row_index,'beforePrice',p.sbdma_official_price,'proposedPrice',proposed));
  seen:=array_append(seen,p.id); n:=n+1;
 END LOOP;
 IF n<>j.total_rows THEN RAISE EXCEPTION 'Incomplete review rows' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('jobId',p_job,'sourceName',j.source_name,'rows',items,'approvalRecorded',false);
END $$;
REVOKE ALL ON FUNCTION public.preview_sbdma_price_review_candidate(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.preview_sbdma_price_review_candidate(uuid,uuid,uuid) TO service_role;
COMMIT;
