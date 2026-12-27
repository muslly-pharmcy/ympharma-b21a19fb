-- Review-only; service-role read contract, no production migration.
BEGIN;
CREATE FUNCTION public.ai_scoped_stock_preview_v1(
  p_actor_user uuid,p_organization uuid,p_branch uuid,p_product uuid,p_as_of date,p_days integer,p_limit integer
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path=pg_catalog,public,pg_temp
AS $$
DECLARE v_scope uuid[]; v_role text; v_out jsonb;
BEGIN
 IF p_actor_user IS NULL OR p_organization IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
 OR (p_product IS NULL)=(p_days IS NULL)
 OR (p_days IS NOT NULL AND (p_days NOT BETWEEN 1 AND 365 OR p_as_of IS NULL OR p_as_of NOT BETWEEN current_date-1 AND current_date+1))
 OR (p_product IS NOT NULL AND p_as_of IS NOT NULL) THEN RAISE EXCEPTION 'Invalid stock preview' USING ERRCODE='22023';END IF;
 SELECT m.branch_scope,m.role::text INTO STRICT v_scope,v_role FROM public.organization_members m
 WHERE m.organization_id=p_organization AND m.user_id=p_actor_user AND m.status='active';
 IF v_scope IS NULL OR array_position(v_scope,NULL::uuid) IS NOT NULL
 OR (cardinality(v_scope)>0 AND (array_ndims(v_scope) IS DISTINCT FROM 1 OR array_lower(v_scope,1) IS DISTINCT FROM 1))
 OR (v_role NOT IN ('owner','admin','manager','pharmacist','staff','viewer')
     AND NOT EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p_actor_user AND r.role::text IN ('admin','superadmin')))
 OR p_branch IS DISTINCT FROM (CASE WHEN cardinality(v_scope)=0 THEN NULL::uuid ELSE v_scope[1] END) THEN
 RAISE EXCEPTION 'Stock preview forbidden' USING ERRCODE='42501';END IF;
 WITH matched AS MATERIALIZED (
 SELECT b.id,b.product_id,b.warehouse_id,b.qty_on_hand,b.qty_reserved,b.expiry_date,b.batch_no
 FROM public.inv_stock_batches b
 JOIN public.wh_warehouses w ON w.id=b.warehouse_id
 JOIN public.catalog_products p ON p.id=b.product_id
 WHERE b.organization_id=p_organization AND w.organization_id=p_organization
      AND (w.branch_id IS NULL OR EXISTS (SELECT 1 FROM public.branches br WHERE br.id=w.branch_id AND br.organization_id=p_organization)) AND (p_branch IS NULL OR w.branch_id=p_branch)
 AND (p.organization_id=p_organization OR (p.status::text='approved' AND p.is_public IS TRUE))
 AND b.qty_on_hand>0
 AND ((p_product IS NOT NULL AND b.product_id=p_product)
 OR (p_days IS NOT NULL AND b.expiry_date BETWEEN p_as_of AND p_as_of+p_days))
 ), preview AS (
 SELECT * FROM matched ORDER BY expiry_date NULLS LAST,id LIMIT p_limit
 )
 SELECT jsonb_build_object('mode',CASE WHEN p_product IS NULL THEN 'expiry' ELSE 'product' END,
 'product_id',p_product,'as_of',p_as_of,'horizon_days',p_days,'on_hand_not_sellable',true,
 'total_batches',(SELECT count(*) FROM matched),'returned_count',(SELECT count(*) FROM preview),
 'truncated',(SELECT count(*) FROM matched)>(SELECT count(*) FROM preview),
 'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'product_id',product_id,'warehouse_id',warehouse_id,
 'qty_on_hand',qty_on_hand::text,'qty_reserved',qty_reserved::text,'expiry_date',expiry_date,'batch_no',batch_no) ORDER BY expiry_date NULLS LAST,id) FROM preview),'[]'::jsonb))
 INTO v_out;
 RETURN v_out;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
 RAISE EXCEPTION 'Stock preview forbidden' USING ERRCODE='42501';
END$$;
REVOKE ALL ON FUNCTION public.ai_scoped_stock_preview_v1(uuid,uuid,uuid,uuid,date,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_scoped_stock_preview_v1(uuid,uuid,uuid,uuid,date,integer,integer) TO service_role;
COMMIT;

