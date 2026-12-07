-- Isolated candidate only. Not a production migration or price authorization.
BEGIN;
CREATE TABLE public.sbdma_price_review_candidate (
 job_id uuid PRIMARY KEY REFERENCES public.catalog_import_jobs(id) ON DELETE RESTRICT,
 organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
 uploader_id uuid NOT NULL,
 reviewer_id uuid NOT NULL CHECK(reviewer_id<>uploader_id),
 evidence_sha256 text NOT NULL CHECK(evidence_sha256 ~ '^[0-9a-f]{64}$'),
 reviewed_at timestamptz NOT NULL DEFAULT now(),
 committed_at timestamptz
);
CREATE TABLE public.sbdma_price_review_lines_candidate (
 job_id uuid NOT NULL REFERENCES public.sbdma_price_review_candidate(job_id) ON DELETE RESTRICT,
 row_id uuid NOT NULL REFERENCES public.catalog_import_rows(id) ON DELETE RESTRICT,
 product_id uuid NOT NULL REFERENCES public.catalog_products(id) ON DELETE RESTRICT,
 before_price numeric(10,2),
 approved_price numeric(10,2) NOT NULL CHECK(approved_price>0),
 PRIMARY KEY(job_id,row_id), UNIQUE(job_id,product_id)
);
ALTER TABLE public.sbdma_price_review_candidate ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sbdma_price_review_lines_candidate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.sbdma_price_review_candidate,public.sbdma_price_review_lines_candidate FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON public.sbdma_price_review_candidate,public.sbdma_price_review_lines_candidate TO service_role;
GRANT UPDATE(committed_at) ON public.sbdma_price_review_candidate TO service_role;

-- Deliberately no broad permission grants. Use the observed existing roles and
-- permissions; org-wide regulated prices require an unscoped membership.
CREATE FUNCTION public.require_sbdma_actor_candidate(p_user uuid,p_org uuid,p_permission text)
RETURNS void LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE actor_role public.org_role; scope uuid[];
BEGIN
 IF p_permission NOT IN ('catalog.write','catalog.verify') THEN
  RAISE EXCEPTION 'Unknown price permission' USING ERRCODE='42501';
 END IF;
 SELECT role,branch_scope INTO actor_role,scope FROM public.organization_members
 WHERE user_id=p_user AND organization_id=p_org AND status='active' FOR SHARE;
 IF NOT FOUND OR actor_role NOT IN ('owner','admin') OR coalesce(cardinality(scope),0)<>0 THEN
  RAISE EXCEPTION 'Org-wide price permission denied' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM public.role_permissions WHERE role=actor_role AND permission_key=p_permission FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Price permission denied' USING ERRCODE='42501'; END IF;
END $$;

CREATE FUNCTION public.approve_sbdma_prices_candidate(p_reviewer uuid,p_org uuid,p_job uuid,p_evidence_sha256 text)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE j public.catalog_import_jobs%ROWTYPE; r record; prev numeric; proposed numeric; n integer:=0;
BEGIN
 IF p_evidence_sha256 IS NULL OR p_evidence_sha256 !~ '^[0-9a-f]{64}$' THEN
  RAISE EXCEPTION 'Independent source evidence required' USING ERRCODE='22023';
 END IF;
 PERFORM public.require_sbdma_actor_candidate(p_reviewer,p_org,'catalog.verify');
 SELECT * INTO j FROM public.catalog_import_jobs WHERE id=p_job FOR UPDATE;
 IF NOT FOUND OR j.organization_id IS DISTINCT FROM p_org OR j.import_kind<>'sbdma'
 OR j.status<>'analyzed' OR NOT j.dry_run OR j.uploaded_by IS NULL OR j.uploaded_by=p_reviewer THEN
  RAISE EXCEPTION 'Price review scope or independence failed' USING ERRCODE='42501';
 END IF;
 PERFORM public.require_sbdma_actor_candidate(j.uploaded_by,p_org,'catalog.write');
 IF j.total_rows NOT BETWEEN 1 AND 5000 OR j.matched_count<>j.total_rows THEN
  RAISE EXCEPTION 'All price rows must be matched and reviewed' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.sbdma_price_review_candidate(job_id,organization_id,uploader_id,reviewer_id,evidence_sha256)
 VALUES(p_job,p_org,j.uploaded_by,p_reviewer,p_evidence_sha256);
 FOR r IN SELECT * FROM public.catalog_import_rows WHERE job_id=p_job ORDER BY matched_product_id,id FOR UPDATE LOOP
  IF r.decision<>'matched' OR r.matched_product_id IS NULL OR r.applied OR
     r.payload->>'sbdma_official_price' IS NULL OR
     r.payload->>'sbdma_official_price' !~ '^(0|[1-9][0-9]{0,7})([.][0-9]{1,2})?$' THEN
   RAISE EXCEPTION 'Invalid official price row' USING ERRCODE='22023';
  END IF;
  proposed:=(r.payload->>'sbdma_official_price')::numeric;
  IF proposed<=0 THEN RAISE EXCEPTION 'Nonpositive official price' USING ERRCODE='22023'; END IF;
  SELECT sbdma_official_price INTO prev FROM public.catalog_products WHERE id=r.matched_product_id
  AND organization_id=p_org AND status='approved' FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Foreign product' USING ERRCODE='42501'; END IF;
  INSERT INTO public.sbdma_price_review_lines_candidate(job_id,row_id,product_id,before_price,approved_price)
  VALUES(p_job,r.id,r.matched_product_id,prev,proposed);
  n:=n+1;
 END LOOP;
 IF n<>j.total_rows THEN RAISE EXCEPTION 'Incomplete price review' USING ERRCODE='22023'; END IF;
 RETURN jsonb_build_object('jobId',p_job,'reviewedRows',n);
END $$;

CREATE FUNCTION public.commit_sbdma_prices_candidate(p_user uuid,p_org uuid,p_job uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE j public.catalog_import_jobs%ROWTYPE; review public.sbdma_price_review_candidate%ROWTYPE;
 r record; prev numeric; n integer:=0; changed integer;
BEGIN
 PERFORM public.require_sbdma_actor_candidate(p_user,p_org,'catalog.write');
 SELECT * INTO j FROM public.catalog_import_jobs WHERE id=p_job FOR UPDATE;
 IF NOT FOUND OR j.organization_id IS DISTINCT FROM p_org OR j.uploaded_by IS DISTINCT FROM p_user
 OR j.import_kind<>'sbdma' THEN RAISE EXCEPTION 'Price commit scope denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO review FROM public.sbdma_price_review_candidate WHERE job_id=p_job FOR UPDATE;
 IF NOT FOUND OR review.organization_id IS DISTINCT FROM p_org OR review.uploader_id IS DISTINCT FROM p_user
 OR review.reviewer_id=p_user THEN RAISE EXCEPTION 'Independent approval missing' USING ERRCODE='42501'; END IF;
 PERFORM public.require_sbdma_actor_candidate(review.reviewer_id,p_org,'catalog.verify');
 IF j.status='committed' AND review.committed_at IS NOT NULL THEN
  RETURN jsonb_build_object('jobId',p_job,'appliedRows',j.total_rows,'reused',true);
 END IF;
 IF j.status<>'analyzed' OR NOT j.dry_run OR review.committed_at IS NOT NULL THEN
  RAISE EXCEPTION 'Price commit state invalid' USING ERRCODE='22023';
 END IF;
 -- Stable product order prevents lock inversion between two batches.
 FOR r IN SELECT l.*,s.payload,s.decision,s.matched_product_id,s.applied
  FROM public.sbdma_price_review_lines_candidate l JOIN public.catalog_import_rows s
  ON s.id=l.row_id AND s.job_id=l.job_id WHERE l.job_id=p_job ORDER BY l.product_id FOR UPDATE OF s LOOP
  IF r.decision<>'matched' OR r.applied OR r.matched_product_id IS DISTINCT FROM r.product_id
  OR r.payload->>'sbdma_official_price' IS NULL
  OR (r.payload->>'sbdma_official_price')::numeric IS DISTINCT FROM r.approved_price THEN
   RAISE EXCEPTION 'Reviewed row changed' USING ERRCODE='22023';
  END IF;
  SELECT sbdma_official_price INTO prev FROM public.catalog_products WHERE id=r.product_id AND organization_id=p_org AND status='approved' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Foreign or deleted product' USING ERRCODE='42501'; END IF;
  IF prev IS DISTINCT FROM r.before_price THEN RAISE EXCEPTION 'Price changed since approval' USING ERRCODE='40001'; END IF;
  n:=n+1;
 END LOOP;
 IF n<>j.total_rows THEN RAISE EXCEPTION 'Incomplete approved batch' USING ERRCODE='22023'; END IF;
 UPDATE public.catalog_import_jobs SET status='committing' WHERE id=p_job;
 UPDATE public.catalog_products p SET sbdma_official_price=l.approved_price
 FROM public.sbdma_price_review_lines_candidate l WHERE l.job_id=p_job AND p.id=l.product_id AND p.organization_id=p_org;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>n THEN RAISE EXCEPTION 'Price update count mismatch'; END IF;
 UPDATE public.catalog_import_rows SET applied=true WHERE job_id=p_job;
 GET DIAGNOSTICS changed=ROW_COUNT;
 IF changed<>n THEN RAISE EXCEPTION 'Applied row count mismatch'; END IF;
 UPDATE public.catalog_import_jobs SET status='committed',dry_run=false,committed_at=now() WHERE id=p_job;
 UPDATE public.sbdma_price_review_candidate SET committed_at=now() WHERE job_id=p_job;
 RETURN jsonb_build_object('jobId',p_job,'appliedRows',n,'reused',false);
END $$;
REVOKE ALL ON FUNCTION public.require_sbdma_actor_candidate(uuid,uuid,text),public.approve_sbdma_prices_candidate(uuid,uuid,uuid,text),public.commit_sbdma_prices_candidate(uuid,uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.require_sbdma_actor_candidate(uuid,uuid,text),public.approve_sbdma_prices_candidate(uuid,uuid,uuid,text),public.commit_sbdma_prices_candidate(uuid,uuid,uuid) TO service_role;

-- Block browser writes to the regulated price even through existing broad catalog
-- write policies. Trusted service writers remain a separate release audit gate.
CREATE FUNCTION public.guard_browser_official_price_candidate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
BEGIN
 IF current_user IN ('anon','authenticated') THEN
  IF TG_OP='INSERT' THEN
   IF NEW.sbdma_official_price IS NOT NULL THEN RAISE EXCEPTION 'Official price requires independent review' USING ERRCODE='42501'; END IF;
  ELSIF NEW.sbdma_official_price IS DISTINCT FROM OLD.sbdma_official_price THEN
   RAISE EXCEPTION 'Official price requires independent review' USING ERRCODE='42501';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_browser_official_price_candidate BEFORE INSERT OR UPDATE ON public.catalog_products
 FOR EACH ROW EXECUTE FUNCTION public.guard_browser_official_price_candidate();
REVOKE ALL ON FUNCTION public.guard_browser_official_price_candidate() FROM PUBLIC,anon,authenticated;
COMMIT;
