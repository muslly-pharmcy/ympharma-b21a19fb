-- TEST CANDIDATE ONLY. Apply after ocr-tenant-transaction-candidate.sql.
BEGIN;
CREATE FUNCTION public.guard_import_job_lifecycle_candidate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE all_rows integer; unique_rows integer; m integer; n integer; a integer; i integer;
BEGIN
 IF TG_OP='DELETE' THEN
   RAISE EXCEPTION 'Import retention requires a separate reviewed path' USING ERRCODE='42501';
 END IF;
 IF TG_OP='INSERT' THEN
   IF NEW.import_kind NOT IN ('invoice_ocr','sbdma') OR NEW.organization_id IS NULL OR NEW.uploaded_by IS NULL
      OR NEW.status<>'analyzing' OR NEW.dry_run IS NOT TRUE OR NEW.total_rows NOT BETWEEN 1 AND 5000 THEN
     RAISE EXCEPTION 'Invalid new import binding or state' USING ERRCODE='22023';
   END IF;
 ELSE
   IF OLD.import_kind='legacy_unbound' OR
      ROW(NEW.organization_id,NEW.uploaded_by,NEW.import_kind,NEW.source_name,NEW.total_rows,NEW.id)
      IS DISTINCT FROM ROW(OLD.organization_id,OLD.uploaded_by,OLD.import_kind,OLD.source_name,OLD.total_rows,OLD.id) THEN
     RAISE EXCEPTION 'Import provenance immutable' USING ERRCODE='42501';
   END IF;
   IF NOT (
      (OLD.status='analyzing' AND NEW.status IN ('analyzing','analyzed','failed') AND NEW.dry_run IS TRUE)
      OR (OLD.import_kind='sbdma' AND OLD.status='analyzed' AND NEW.status='committing' AND NEW.dry_run IS TRUE)
      OR (OLD.import_kind='sbdma' AND OLD.status='committing' AND NEW.status IN ('committed','failed') AND NEW.dry_run IS FALSE)
   ) THEN RAISE EXCEPTION 'Invalid import state transition' USING ERRCODE='42501'; END IF;
 END IF;
 PERFORM 1 FROM public.organization_members
   WHERE user_id=NEW.uploaded_by AND organization_id=NEW.organization_id AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Import membership unavailable' USING ERRCODE='42501'; END IF;
 IF NEW.status='analyzed' THEN
   SELECT count(*),count(DISTINCT row_index),
     count(*) FILTER(WHERE decision='matched'),count(*) FILTER(WHERE decision='new'),
     count(*) FILTER(WHERE decision='ambiguous'),count(*) FILTER(WHERE decision='invalid')
   INTO all_rows,unique_rows,m,n,a,i
   FROM public.catalog_import_rows WHERE job_id=NEW.id;
   IF all_rows<>NEW.total_rows OR unique_rows<>all_rows OR
     ROW(m,n,a,i) IS DISTINCT FROM ROW(NEW.matched_count,NEW.new_count,NEW.ambiguous_count,NEW.invalid_count) THEN
     RAISE EXCEPTION 'Import rows or counts incomplete' USING ERRCODE='22023';
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE FUNCTION public.guard_import_row_lifecycle_candidate()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE j public.catalog_import_jobs%ROWTYPE; jid uuid;
BEGIN
 IF TG_OP='DELETE' THEN jid:=OLD.job_id; ELSE jid:=NEW.job_id; END IF;
 SELECT * INTO j FROM public.catalog_import_jobs WHERE id=jid FOR UPDATE;
 IF NOT FOUND OR j.import_kind NOT IN ('invoice_ocr','sbdma') OR j.organization_id IS NULL THEN
   RAISE EXCEPTION 'Unbound import row' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM public.organization_members WHERE user_id=j.uploaded_by AND organization_id=j.organization_id AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Import membership unavailable' USING ERRCODE='42501'; END IF;
 IF TG_OP='UPDATE' AND ROW(NEW.id,NEW.job_id,NEW.row_index) IS DISTINCT FROM ROW(OLD.id,OLD.job_id,OLD.row_index) THEN
   RAISE EXCEPTION 'Import row identity immutable' USING ERRCODE='42501';
 END IF;
 IF j.status<>'analyzing' THEN
   IF TG_OP='UPDATE' AND j.import_kind='sbdma' AND j.status='committing' THEN
     IF ROW(NEW.payload,NEW.decision,NEW.matched_product_id,NEW.candidate_ids,NEW.confidence,NEW.created_at)
       IS DISTINCT FROM ROW(OLD.payload,OLD.decision,OLD.matched_product_id,OLD.candidate_ids,OLD.confidence,OLD.created_at)
       OR (OLD.applied IS TRUE AND NEW.applied IS NOT TRUE) THEN
       RAISE EXCEPTION 'Committing row provenance immutable' USING ERRCODE='42501';
     END IF;
     RETURN NEW;
   END IF;
   RAISE EXCEPTION 'Analyzed or closed import rows immutable' USING ERRCODE='42501';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 IF NEW.row_index<0 OR NEW.row_index>=j.total_rows OR jsonb_typeof(NEW.payload)<>'object' OR NEW.applied IS TRUE
    OR (NEW.decision='matched' AND NEW.matched_product_id IS NULL)
    OR (NEW.decision<>'matched' AND NEW.matched_product_id IS NOT NULL) THEN
   RAISE EXCEPTION 'Invalid import row' USING ERRCODE='22023';
 END IF;
 IF EXISTS(SELECT 1 FROM public.catalog_import_rows r WHERE r.job_id=jid AND r.row_index=NEW.row_index AND r.id<>NEW.id) THEN
   RAISE EXCEPTION 'Duplicate import row index' USING ERRCODE='23505';
 END IF;
 IF (j.import_kind='invoice_ocr' AND NEW.payload ? 'sbdma_official_price')
    OR (j.import_kind='sbdma' AND NEW.payload ?| ARRAY['_quantity','_unit_cost','_observed_selling_price','_batch_no','_expiry_date']) THEN
   RAISE EXCEPTION 'Import source payload mismatch' USING ERRCODE='22023';
 END IF;
 IF NEW.matched_product_id IS NOT NULL THEN
   PERFORM 1 FROM public.catalog_products WHERE id=NEW.matched_product_id AND organization_id=j.organization_id FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Foreign matched product' USING ERRCODE='42501'; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM unnest(NEW.candidate_ids) c(id)
   LEFT JOIN public.catalog_products p ON p.id=c.id AND p.organization_id=j.organization_id WHERE p.id IS NULL) THEN
   RAISE EXCEPTION 'Foreign candidate product' USING ERRCODE='42501';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_import_job_lifecycle_candidate BEFORE INSERT OR UPDATE OR DELETE ON public.catalog_import_jobs
 FOR EACH ROW EXECUTE FUNCTION public.guard_import_job_lifecycle_candidate();
CREATE TRIGGER guard_import_row_lifecycle_candidate BEFORE INSERT OR UPDATE OR DELETE ON public.catalog_import_rows
 FOR EACH ROW EXECUTE FUNCTION public.guard_import_row_lifecycle_candidate();
REVOKE ALL ON FUNCTION public.guard_import_job_lifecycle_candidate() FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.guard_import_row_lifecycle_candidate() FROM PUBLIC,anon,authenticated;
COMMIT;
