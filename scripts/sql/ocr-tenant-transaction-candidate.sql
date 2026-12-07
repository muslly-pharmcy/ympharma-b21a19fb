-- Isolated candidate only, NOT a migration. See docs/engineering/OCR_TENANT_TRANSACTION_CANDIDATE.md.
BEGIN;
-- Deliberately do not create the missing general purchasing.write key:
-- doing so would activate broad pre-existing PO table write policies.
-- Proposed narrow draft-only permission: owner/admin, no direct PO rights.
INSERT INTO public.permissions(key,resource,action,description)
 VALUES ('ocr.purchase.draft','ocr.purchase','draft','Create tenant-bound OCR purchase draft only');
INSERT INTO public.role_permissions(role,permission_key)
 VALUES ('owner','ocr.purchase.draft'),('admin','ocr.purchase.draft');
ALTER TABLE public.catalog_import_jobs
 ADD COLUMN organization_id uuid REFERENCES public.organizations(id) ON DELETE RESTRICT,
 ADD COLUMN import_kind text NOT NULL DEFAULT 'legacy_unbound',
 ADD CONSTRAINT import_binding_candidate CHECK (
   (import_kind='legacy_unbound' AND organization_id IS NULL)
   OR (import_kind IN ('invoice_ocr','sbdma') AND organization_id IS NOT NULL)
 );
ALTER TABLE public.purchase_orders
 ADD COLUMN source_ocr_job_id uuid UNIQUE REFERENCES public.catalog_import_jobs(id) ON DELETE RESTRICT;
REVOKE ALL ON public.catalog_import_jobs, public.catalog_import_rows FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.catalog_import_jobs, public.catalog_import_rows TO authenticated;
DROP POLICY IF EXISTS cat_import_jobs_admin_all ON public.catalog_import_jobs;
DROP POLICY IF EXISTS cat_import_rows_admin_all ON public.catalog_import_rows;
ALTER TABLE public.catalog_import_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.catalog_import_rows ENABLE ROW LEVEL SECURITY;
CREATE POLICY import_jobs_read_candidate ON public.catalog_import_jobs FOR SELECT TO authenticated USING (true);
CREATE POLICY import_jobs_scope_candidate ON public.catalog_import_jobs AS RESTRICTIVE FOR SELECT TO authenticated USING (
 organization_id IS NOT NULL AND import_kind IN ('invoice_ocr','sbdma')
 AND uploaded_by=(SELECT auth.uid()) AND public.is_org_member(organization_id,(SELECT auth.uid()))
);
CREATE POLICY import_rows_read_candidate ON public.catalog_import_rows FOR SELECT TO authenticated USING (true);
CREATE POLICY import_rows_scope_candidate ON public.catalog_import_rows AS RESTRICTIVE FOR SELECT TO authenticated USING (
 EXISTS (SELECT 1 FROM public.catalog_import_jobs j WHERE j.id=job_id AND j.uploaded_by=(SELECT auth.uid())
 AND j.organization_id IS NOT NULL AND j.import_kind IN ('invoice_ocr','sbdma')
 AND public.is_org_member(j.organization_id,(SELECT auth.uid())))
);
CREATE FUNCTION public.create_ocr_purchase_draft_candidate(
 p_user uuid,p_org uuid,p_job uuid,p_supplier uuid,p_warehouse uuid,p_currency text,p_notes text
) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path=pg_catalog AS $$
DECLARE
 j public.catalog_import_jobs%ROWTYPE;
 existing public.purchase_orders%ROWTYPE;
 r public.catalog_import_rows%ROWTYPE;
 q numeric; c numeric; amount numeric:=0; n integer:=0; po uuid; expiry text; batch text; qty text; cost text;
 member_role public.org_role; allowed_branches uuid[]; selected_branch uuid;
BEGIN
 IF p_user IS NULL OR p_org IS NULL OR p_job IS NULL OR p_supplier IS NULL OR p_warehouse IS NULL
 OR p_currency IS NULL OR p_currency NOT IN ('YER','SAR','USD') OR length(coalesce(p_notes,''))>2000 THEN
   RAISE EXCEPTION 'Invalid OCR draft request' USING ERRCODE='22023';
 END IF;
 -- Trusted service must derive p_user from verified Auth, never browser input.
 SELECT role,branch_scope INTO member_role,allowed_branches
 FROM public.organization_members WHERE user_id=p_user AND organization_id=p_org AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membership denied' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.role_permissions WHERE role=member_role AND permission_key='ocr.purchase.draft' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Narrow OCR permission denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.catalog_import_jobs WHERE id=p_job FOR UPDATE;
 IF NOT FOUND OR j.organization_id IS DISTINCT FROM p_org OR j.uploaded_by IS DISTINCT FROM p_user
 OR j.import_kind<>'invoice_ocr' OR j.status<>'analyzed' OR j.dry_run IS NOT TRUE THEN
   RAISE EXCEPTION 'OCR job unavailable' USING ERRCODE='42501';
 END IF;
 PERFORM 1 FROM public.sup_suppliers WHERE id=p_supplier AND organization_id=p_org AND status='active' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Foreign or inactive supplier' USING ERRCODE='42501'; END IF;
 SELECT branch_id INTO selected_branch FROM public.wh_warehouses
 WHERE id=p_warehouse AND organization_id=p_org AND is_active FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Foreign or inactive warehouse' USING ERRCODE='42501'; END IF;
 IF (cardinality(allowed_branches)>0 AND (selected_branch IS NULL OR (selected_branch=ANY(allowed_branches)) IS NOT TRUE))
 OR public.has_org_permission(p_user,p_org,'ocr.purchase.draft',selected_branch) IS NOT TRUE THEN
   RAISE EXCEPTION 'Warehouse branch permission denied' USING ERRCODE='42501';
 END IF;
 SELECT * INTO existing FROM public.purchase_orders WHERE source_ocr_job_id=p_job FOR SHARE;
 IF FOUND THEN
   IF existing.organization_id IS DISTINCT FROM p_org OR existing.created_by IS DISTINCT FROM p_user
   OR existing.supplier_id IS DISTINCT FROM p_supplier OR existing.warehouse_id IS DISTINCT FROM p_warehouse
   OR existing.currency IS DISTINCT FROM p_currency OR existing.notes IS DISTINCT FROM p_notes OR existing.status<>'draft' THEN
     RAISE EXCEPTION 'Retry differs or draft no longer editable' USING ERRCODE='22023';
   END IF;
   RETURN jsonb_build_object('poId',existing.id,'code',existing.code,'reused',true,
     'linesCreated',(SELECT count(*) FROM public.purchase_order_lines WHERE po_id=existing.id));
 END IF;
 IF j.total_rows<1 OR j.total_rows>5000 THEN RAISE EXCEPTION 'Invalid row count' USING ERRCODE='22023'; END IF;
 FOR r IN SELECT * FROM public.catalog_import_rows WHERE job_id=p_job ORDER BY row_index FOR UPDATE LOOP
   IF r.row_index<>n OR r.decision<>'matched' OR r.matched_product_id IS NULL OR jsonb_typeof(r.payload)<>'object' THEN
     RAISE EXCEPTION 'Incomplete or duplicate row' USING ERRCODE='22023';
   END IF;
   PERFORM 1 FROM public.catalog_products WHERE id=r.matched_product_id AND organization_id=p_org FOR SHARE;
   IF NOT FOUND THEN RAISE EXCEPTION 'Foreign product' USING ERRCODE='42501'; END IF;
   qty:=r.payload->>'_quantity'; cost:=r.payload->>'_unit_cost';
   IF qty IS NULL OR qty !~ '^(0|[1-9][0-9]{0,9})([.][0-9]{1,3})?$'
   OR cost IS NULL OR cost !~ '^(0|[1-9][0-9]{0,9})([.][0-9]{1,4})?$' THEN
     RAISE EXCEPTION 'Invalid decimal' USING ERRCODE='22023';
   END IF;
   q:=qty::numeric; c:=cost::numeric;
   IF q<=0 OR c<=0 THEN RAISE EXCEPTION 'Nonpositive quantity or cost' USING ERRCODE='22023'; END IF;
   expiry:=nullif(r.payload->>'_expiry_date','');
   IF expiry IS NOT NULL AND (expiry !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' OR to_char(expiry::date,'YYYY-MM-DD')<>expiry)
     THEN RAISE EXCEPTION 'Invalid expiry' USING ERRCODE='22023'; END IF;
   batch:=nullif(btrim(r.payload->>'_batch_no'),'');
   IF length(batch)>100 THEN RAISE EXCEPTION 'Batch too long' USING ERRCODE='22023'; END IF;
   amount:=amount+q*c; n:=n+1;
 END LOOP;
 IF n<>j.total_rows OR round(amount,4)>9999999999.9999 THEN
   RAISE EXCEPTION 'Invalid total or incomplete job' USING ERRCODE='22023';
 END IF;
 INSERT INTO public.purchase_orders(organization_id,supplier_id,warehouse_id,code,status,total_amount,currency,notes,created_by,metadata,source_ocr_job_id)
 VALUES(p_org,p_supplier,p_warehouse,'PO-OCR-'||p_job::text,'draft',round(amount,4),p_currency,p_notes,p_user,
 jsonb_build_object('source','invoice-ocr','source_job_id',p_job,'review_state','needs_confirmation'),p_job)
 RETURNING id INTO po;
 INSERT INTO public.purchase_order_lines(po_id,product_id,line_no,qty_ordered,unit_cost,batch_no,expiry_date)
 SELECT po,matched_product_id,row_index+1,(payload->>'_quantity')::numeric,(payload->>'_unit_cost')::numeric,
 nullif(btrim(payload->>'_batch_no'),''),nullif(payload->>'_expiry_date','')::date
 FROM public.catalog_import_rows WHERE job_id=p_job ORDER BY row_index;
 RETURN jsonb_build_object('poId',po,'code','PO-OCR-'||p_job::text,'reused',false,'linesCreated',n);
END $$;
REVOKE ALL ON FUNCTION public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text) TO service_role;
COMMIT;
