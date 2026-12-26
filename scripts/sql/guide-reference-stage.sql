BEGIN;
-- Isolated candidate: source reference only. Does not write catalog_products or stock.
CREATE TABLE public.guide_reference_import_batches(
 id uuid PRIMARY KEY, organization_id uuid NOT NULL REFERENCES public.organizations(id),
 source_url text NOT NULL CHECK (source_url='https://guide.muslly.com/data.js?v=7d59bfacba54'),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 source_retrieved_on date NOT NULL,
 expected_rows integer NOT NULL CHECK(expected_rows>0),
 state text NOT NULL DEFAULT 'loading' CHECK(state IN('loading','review_ready')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), sealed_at timestamptz,
 UNIQUE (organization_id,source_sha256), UNIQUE(id,organization_id),
 CHECK((state='review_ready')=(sealed_at IS NOT NULL))
);
CREATE TABLE public.guide_reference_import_rows(
 batch_id uuid NOT NULL,organization_id uuid NOT NULL,source_id bigint NOT NULL CHECK(source_id>0),
 name text NOT NULL,scientific_name text,manufacturer text,concentration text,packaging text,agent_name text,source_item_code text,
 reference_price_yer numeric(16,4) CHECK(reference_price_yer>0),price_status text NOT NULL CHECK(price_status IN('available_reference','missing_or_nonpositive','conflict')),
 decision text NOT NULL CHECK(decision IN('invalid_name','new_reference_only','review_name_or_conflicting_fields','exact_reference_fields_review')),
 candidates_count integer NOT NULL CHECK(candidates_count>=0),raw_source jsonb NOT NULL,
 verified_identity boolean NOT NULL DEFAULT false CHECK(NOT verified_identity),auto_publish boolean NOT NULL DEFAULT false CHECK(NOT auto_publish),
 PRIMARY KEY(batch_id,source_id),FOREIGN KEY(batch_id,organization_id) REFERENCES public.guide_reference_import_batches(id,organization_id),
 CHECK ((price_status='available_reference')=(reference_price_yer IS NOT NULL)),
 CHECK(jsonb_typeof(raw_source)='object' AND (raw_source->>'id')::bigint=source_id)
);
ALTER TABLE public.guide_reference_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.guide_reference_import_rows ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.guide_reference_import_batches,public.guide_reference_import_rows FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT ON public.guide_reference_import_batches,public.guide_reference_import_rows TO authenticated;
GRANT SELECT,INSERT ON public.guide_reference_import_batches TO service_role;
GRANT UPDATE(state,sealed_at) ON public.guide_reference_import_batches TO service_role;
GRANT SELECT,INSERT ON public.guide_reference_import_rows TO service_role;
CREATE POLICY guide_batches_scoped_review ON public.guide_reference_import_batches FOR SELECT TO authenticated USING (
 state='review_ready' AND EXISTS(SELECT 1 FROM public.organization_members m WHERE m.organization_id=guide_reference_import_batches.organization_id AND m.user_id=auth.uid() AND m.status='active' AND m.role::text IN('owner','admin','manager'))
);
CREATE POLICY guide_rows_scoped_review ON public.guide_reference_import_rows FOR SELECT TO authenticated USING (
 EXISTS(SELECT 1 FROM public.guide_reference_import_batches b WHERE b.id=guide_reference_import_rows.batch_id AND b.organization_id=guide_reference_import_rows.organization_id AND b.state='review_ready')
);
CREATE FUNCTION public.guard_guide_reference_batch_candidate() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.state<>'loading' OR NEW.sealed_at IS NOT NULL THEN RAISE EXCEPTION 'GUIDE_REFERENCE_MUST_START_LOADING';END IF;
  RETURN NEW;
 END IF;
 IF OLD.state<>'loading' OR NEW.state<>'review_ready' OR NEW.sealed_at IS NULL OR (to_jsonb(NEW)-ARRAY['state','sealed_at']) IS DISTINCT FROM (to_jsonb(OLD)-ARRAY['state','sealed_at']) OR (SELECT count(*) FROM public.guide_reference_import_rows WHERE batch_id=OLD.id AND organization_id=OLD.organization_id)<>OLD.expected_rows THEN RAISE EXCEPTION 'GUIDE_REFERENCE_INVALID_SEAL';END IF;
 RETURN NEW;
END$$;
REVOKE ALL ON FUNCTION public.guard_guide_reference_batch_candidate() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guide_reference_batch_gate BEFORE INSERT OR UPDATE ON public.guide_reference_import_batches FOR EACH ROW EXECUTE FUNCTION public.guard_guide_reference_batch_candidate();
CREATE FUNCTION public.guard_guide_reference_insert_candidate() RETURNS trigger
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.guide_reference_import_batches;
BEGIN
 SELECT * INTO STRICT b FROM public.guide_reference_import_batches WHERE id=NEW.batch_id AND organization_id=NEW.organization_id FOR SHARE;
 IF b.state<>'loading' THEN RAISE EXCEPTION 'GUIDE_REFERENCE_SEALED';END IF;
 RETURN NEW;
END$$;
REVOKE ALL ON FUNCTION public.guard_guide_reference_insert_candidate() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER guide_reference_loading_only BEFORE INSERT ON public.guide_reference_import_rows FOR EACH ROW EXECUTE FUNCTION public.guard_guide_reference_insert_candidate();
CREATE INDEX guide_reference_review_scope_idx ON public.guide_reference_import_rows(organization_id,batch_id,decision,source_id);
-- Only service-side ingestion, explicit sealed-state/count gate and no automatic approval.
CREATE FUNCTION public.seal_guide_reference_candidate(p_batch uuid,p_org uuid) RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE b public.guide_reference_import_batches;n integer;
BEGIN
 SELECT * INTO STRICT b FROM public.guide_reference_import_batches WHERE id=p_batch AND organization_id=p_org FOR UPDATE;
 SELECT count(*) INTO n FROM public.guide_reference_import_rows WHERE batch_id=p_batch AND organization_id=p_org;
 IF n<>b.expected_rows THEN RAISE EXCEPTION 'INCOMPLETE_GUIDE_REFERENCE';END IF;
 IF b.state='loading' THEN UPDATE public.guide_reference_import_batches SET state='review_ready',sealed_at=clock_timestamp() WHERE id=p_batch AND organization_id=p_org AND state='loading';END IF;
 RETURN n;
END$$;
REVOKE ALL ON FUNCTION public.seal_guide_reference_candidate(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.seal_guide_reference_candidate(uuid,uuid) TO service_role;
COMMIT;
