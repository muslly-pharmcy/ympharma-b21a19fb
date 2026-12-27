-- Review-only candidate. No production migration.
BEGIN;
CREATE FUNCTION public.ai_scoped_catalog_search_v1(
  p_actor_user uuid,p_organization uuid,p_branch uuid,
  p_query text,p_code text,p_supplier text,p_limit integer
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER
SET search_path=pg_catalog,public,pg_temp
AS $$
DECLARE v_scope uuid[]; v_role text; v_q text; v_c text; v_s text; v_out jsonb;
BEGIN
 v_q:=nullif(btrim(p_query),'');v_c:=nullif(btrim(p_code),'');v_s:=nullif(btrim(p_supplier),'');
 IF p_actor_user IS NULL OR p_organization IS NULL OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50
 OR (v_q IS NULL AND v_c IS NULL AND v_s IS NULL) OR length(v_q)>160 OR length(v_c)>120 OR length(v_s)>120 THEN
   RAISE EXCEPTION 'Invalid catalog search' USING ERRCODE='22023';
 END IF;
 SELECT m.branch_scope,m.role::text INTO STRICT v_scope,v_role FROM public.organization_members m
 WHERE m.organization_id=p_organization AND m.user_id=p_actor_user AND m.status='active';
 IF v_scope IS NULL OR array_position(v_scope,NULL::uuid) IS NOT NULL
 OR (cardinality(v_scope)>0 AND (array_ndims(v_scope) IS DISTINCT FROM 1 OR array_lower(v_scope,1) IS DISTINCT FROM 1))
 OR (v_role NOT IN ('owner','admin','manager','pharmacist','staff','viewer')
     AND NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id=p_actor_user AND r.role::text IN ('admin','superadmin')))
 OR p_branch IS DISTINCT FROM (CASE WHEN cardinality(v_scope)=0 THEN NULL::uuid ELSE v_scope[1] END) THEN
   RAISE EXCEPTION 'Catalog scope forbidden' USING ERRCODE='42501';
 END IF;
 -- Bound literal substring; wildcards cannot expand or infer hidden fields.
 v_q:='%'||replace(replace(replace(v_q,E'\\',E'\\\\'),'%',E'\\%'),'_',E'\\_')||'%';
 v_s:='%'||replace(replace(replace(v_s,E'\\',E'\\\\'),'%',E'\\%'),'_',E'\\_')||'%';
 WITH scoped_stock AS MATERIALIZED (
    SELECT DISTINCT b.product_id FROM public.inv_stock_batches b JOIN public.wh_warehouses w ON w.id=b.warehouse_id
    WHERE b.organization_id=p_organization AND w.organization_id=p_organization
      AND (w.branch_id IS NULL OR EXISTS (SELECT 1 FROM public.branches br WHERE br.id=w.branch_id AND br.organization_id=p_organization)) AND (p_branch IS NULL OR w.branch_id=p_branch)
 ), matches AS MATERIALIZED (
  SELECT p.id,p.name_ar,p.name_en,p.barcode,(p.organization_id=p_organization) IS TRUE AS owned,
    CASE WHEN p.organization_id=p_organization THEN p.store_code END AS store_code,
    CASE WHEN p.organization_id=p_organization THEN p.supplier_name_text END AS supplier_name_text,
    CASE WHEN p.organization_id=p_organization THEN p.generic_name END AS generic_name,
    CASE WHEN p.organization_id=p_organization THEN p.brand END AS brand
  FROM public.catalog_products p LEFT JOIN scoped_stock local ON local.product_id=p.id
  WHERE
    ((p.organization_id=p_organization AND p_branch IS NULL)
     OR (
       (p.organization_id=p_organization OR (p.status::text='approved' AND p.is_public IS TRUE))
       AND local.product_id IS NOT NULL
     ))
  AND (v_c IS NULL OR (p.organization_id=p_organization AND p.store_code=v_c))
  AND (v_s IS NULL OR (p.organization_id=p_organization AND p.supplier_name_text ILIKE v_s ESCAPE E'\\'))
  AND (v_q IS NULL OR p.name_ar ILIKE v_q ESCAPE E'\\' OR p.name_en ILIKE v_q ESCAPE E'\\'
       OR p.barcode ILIKE v_q ESCAPE E'\\'
       OR (p.organization_id=p_organization AND (
          p.brand ILIKE v_q ESCAPE E'\\' OR p.generic_name ILIKE v_q ESCAPE E'\\' OR p.store_code ILIKE v_q ESCAPE E'\\')))
 ), preview AS (SELECT * FROM matches ORDER BY name_ar,id LIMIT p_limit)
 SELECT jsonb_build_object(
   'source','scoped_catalog_identity','stock_amount_claimed',false,'retail_price_claimed',false,'clinical_verified',false,
   'total_matching',(SELECT count(*) FROM matches),'returned_count',(SELECT count(*) FROM preview),
   'truncated',(SELECT count(*) FROM matches)>(SELECT count(*) FROM preview),
   'items',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'name_ar',name_ar,'name_en',name_en,'barcode',barcode,
       'identity_scope',CASE WHEN owned THEN 'organization_owned' ELSE 'approved_public_local_stock_record' END,
       'store_code',store_code,'supplier_name_text',supplier_name_text,'generic_name',generic_name,'brand',brand) ORDER BY name_ar,id) FROM preview),'[]'::jsonb)
 ) INTO v_out;
 RETURN v_out;
EXCEPTION WHEN no_data_found OR too_many_rows THEN
 RAISE EXCEPTION 'Catalog scope forbidden' USING ERRCODE='42501';
END;
$$;
REVOKE ALL ON FUNCTION public.ai_scoped_catalog_search_v1(uuid,uuid,uuid,text,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.ai_scoped_catalog_search_v1(uuid,uuid,uuid,text,text,text,integer) TO service_role;
COMMIT;

