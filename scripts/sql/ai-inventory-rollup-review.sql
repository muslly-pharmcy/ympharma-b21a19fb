-- Review-only candidate; not a migration or production operation.
-- service-only, caller's active membership independently revalidated.
BEGIN;
CREATE FUNCTION public.ai_stock_rollup_v1(
  p_actor_user uuid, p_organization uuid, p_branch uuid,
  p_product uuid, p_threshold numeric
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  v_scope uuid[];
  v_role text;
  v_out jsonb;
BEGIN
  IF p_actor_user IS NULL OR p_organization IS NULL OR
     (p_product IS NULL) = (p_threshold IS NULL)
     OR (p_threshold IS NOT NULL AND (p_threshold < 0 OR p_threshold::text IN ('NaN','Infinity','-Infinity'))) THEN
    RAISE EXCEPTION 'Invalid stock scope or filter' USING ERRCODE='22023';
  END IF;
  SELECT m.branch_scope, m.role::text INTO STRICT v_scope, v_role
  FROM public.organization_members m
  WHERE m.organization_id=p_organization AND m.user_id=p_actor_user AND m.status='active';
  IF v_scope IS NULL OR array_position(v_scope,NULL::uuid) IS NOT NULL
      OR (cardinality(v_scope)>0 AND (array_ndims(v_scope) IS DISTINCT FROM 1 OR array_lower(v_scope,1) IS DISTINCT FROM 1))
      OR (v_role NOT IN ('owner','admin','manager','pharmacist','staff','viewer')
          AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=p_actor_user AND r.role::text IN ('admin','superadmin')))
      OR p_branch IS DISTINCT FROM (CASE WHEN cardinality(v_scope)=0 THEN NULL::uuid ELSE v_scope[1] END) THEN
    RAISE EXCEPTION 'Stock scope forbidden' USING ERRCODE='42501';
  END IF;
  -- Use exact numeric aggregates in a single statement, independent of REST row ceilings.
  WITH totals AS MATERIALIZED (
    SELECT b.product_id, count(*) AS tracked, sum(b.qty_on_hand) AS total
    FROM public.inv_stock_batches b
    JOIN public.wh_warehouses w ON w.id=b.warehouse_id
    JOIN public.catalog_products p ON p.id=b.product_id
    WHERE b.organization_id=p_organization AND w.organization_id=p_organization
      AND (w.branch_id IS NULL OR EXISTS (SELECT 1 FROM public.branches br WHERE br.id=w.branch_id AND br.organization_id=p_organization))
      AND (p.organization_id=p_organization OR (p.status::text='approved' AND p.is_public IS TRUE))
      AND (p_branch IS NULL OR w.branch_id=p_branch)
      AND (p_product IS NULL OR b.product_id=p_product)
    GROUP BY b.product_id
  )
  SELECT CASE WHEN p_product IS NOT NULL THEN
    jsonb_build_object('mode','product','product_id',p_product,
      'tracked_batch_count',coalesce((SELECT tracked FROM totals),0),
      'total_on_hand',(SELECT total::text FROM totals))
  ELSE
    jsonb_build_object('mode','low_stock','tracked_only',true,'threshold',p_threshold::text,
      'total_matching',(SELECT count(*) FROM totals WHERE total <= p_threshold),
      'items',coalesce((SELECT jsonb_agg(jsonb_build_object('product_id',product_id,'total_on_hand',total::text,'tracked_batch_count',tracked) ORDER BY total,product_id)
        FROM (SELECT * FROM totals WHERE total <= p_threshold ORDER BY total,product_id LIMIT 25) x),'[]'::jsonb))
  END INTO v_out;
  RETURN v_out;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
  RAISE EXCEPTION 'Stock scope forbidden' USING ERRCODE='42501';
END;
$$;
REVOKE ALL ON FUNCTION public.ai_stock_rollup_v1(uuid,uuid,uuid,uuid,numeric) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.ai_stock_rollup_v1(uuid,uuid,uuid,uuid,numeric) TO service_role;
COMMIT;

