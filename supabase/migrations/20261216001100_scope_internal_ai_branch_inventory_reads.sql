BEGIN;

-- Keep the existing APIs and effective grants; scope internal reads on each branch.
CREATE OR REPLACE FUNCTION public.ai_get_branch_availability(_product_query text)
 RETURNS TABLE(product_id uuid, product_name text, branch_name text, in_stock boolean)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT p.id, p.name, b.name,
         (coalesce(bi.qty,0) - coalesce(bi.reserved_qty,0)) > 0
  FROM public.products p
  JOIN public.branch_inventory bi ON bi.product_id = p.id
  JOIN public.branches b ON b.id = bi.branch_id
  WHERE p.is_published = true
    AND ((session_user = 'service_role' OR pg_catalog.current_setting('role', true) = 'service_role') OR ((SELECT auth.uid()) IS NOT NULL AND b.is_active IS TRUE AND public.has_branch_access((SELECT auth.uid()), b.id)))
    AND (p.name ILIKE '%' || _product_query || '%' OR p.brand ILIKE '%' || _product_query || '%')
  ORDER BY p.name, b.name
  LIMIT 30;
$function$;

CREATE OR REPLACE FUNCTION public.ai_list_branches()
 RETURNS TABLE(id uuid, code text, name text, address text, phone text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  SELECT b.id, b.code, b.name, b.address, b.phone
  FROM public.branches b
  WHERE b.is_active = true
    AND ((session_user = 'service_role' OR pg_catalog.current_setting('role', true) = 'service_role') OR ((SELECT auth.uid()) IS NOT NULL AND (
    public.has_branch_access((SELECT auth.uid()), b.id)
    OR EXISTS (SELECT 1 FROM public.organization_members m
      WHERE m.organization_id = b.organization_id AND m.user_id = (SELECT auth.uid())
        AND m.status = 'active')
  )))
  ORDER BY b.name;
$function$;

CREATE OR REPLACE FUNCTION public.branch_reorder_suggestions(_branch_id uuid, _lookback_days integer DEFAULT 30, _coverage_days integer DEFAULT 14, _limit integer DEFAULT 100, _offset integer DEFAULT 0)
 RETURNS TABLE(branch_id uuid, product_id uuid, product_name text, on_hand integer, reserved integer, available integer, reorder_point integer, movement_qty_30d integer, daily_velocity numeric, suggested_restock_qty integer, urgency text, reason text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
  WITH authorized_branch AS (
    SELECT b.id FROM public.branches b WHERE b.id = _branch_id AND ((session_user = 'service_role' OR pg_catalog.current_setting('role', true) = 'service_role') OR ((SELECT auth.uid()) IS NOT NULL AND b.is_active IS TRUE AND public.has_branch_access((SELECT auth.uid()), b.id)))
  ), movement AS (
    SELECT ti.product_id AS pid,
           0::int AS in_qty,
           COALESCE(SUM(ti.qty_received), 0)::int AS out_qty
    FROM public.transfer_items ti
    JOIN public.inventory_transfers t ON t.id = ti.transfer_id
    JOIN authorized_branch ab ON ab.id = t.source_branch_id
    WHERE t.source_branch_id = _branch_id
      AND t.status::text = 'COMPLETED'
      AND t.updated_at >= now() - make_interval(days => _lookback_days)
    GROUP BY ti.product_id
  )
  SELECT
    bi.branch_id,
    bi.product_id,
    p.name AS product_name,
    bi.qty AS on_hand,
    bi.reserved_qty AS reserved,
    GREATEST(bi.qty - bi.reserved_qty, 0) AS available,
    bi.reorder_point,
    COALESCE(m.out_qty, 0) AS movement_qty_30d,
    ROUND(COALESCE(m.out_qty, 0)::numeric / NULLIF(_lookback_days, 0), 3) AS daily_velocity,
    GREATEST(
      CEIL(COALESCE(m.out_qty, 0)::numeric / NULLIF(_lookback_days, 0) * _coverage_days)::int
        - GREATEST(bi.qty - bi.reserved_qty, 0),
      (COALESCE(bi.reorder_point, 0) * 2) - GREATEST(bi.qty - bi.reserved_qty, 0),
      1
    )::int AS suggested_restock_qty,
    CASE
      WHEN GREATEST(bi.qty - bi.reserved_qty, 0) = 0 THEN 'critical'
      WHEN GREATEST(bi.qty - bi.reserved_qty, 0) <= COALESCE(bi.reorder_point, 0) / 2 THEN 'high'
      ELSE 'medium'
    END AS urgency,
    CASE
      WHEN GREATEST(bi.qty - bi.reserved_qty, 0) = 0 THEN 'Out of stock at branch'
      WHEN GREATEST(bi.qty - bi.reserved_qty, 0) <= COALESCE(bi.reorder_point, 0)
        THEN format('Available %s ≤ reorder_point %s', GREATEST(bi.qty - bi.reserved_qty, 0), bi.reorder_point)
      ELSE 'Below coverage target'
    END AS reason
  FROM public.branch_inventory bi
  JOIN authorized_branch ab ON ab.id = bi.branch_id
  JOIN public.products p ON p.id = bi.product_id
  LEFT JOIN movement m ON m.pid = bi.product_id
  WHERE bi.branch_id = _branch_id
    AND bi.reorder_point IS NOT NULL
    AND bi.reorder_point > 0
    AND GREATEST(bi.qty - bi.reserved_qty, 0) <= bi.reorder_point
  ORDER BY
    CASE
      WHEN GREATEST(bi.qty - bi.reserved_qty, 0) = 0 THEN 0
      WHEN GREATEST(bi.qty - bi.reserved_qty, 0) <= COALESCE(bi.reorder_point, 0) / 2 THEN 1
      ELSE 2
    END,
    COALESCE(m.out_qty, 0) DESC,
    bi.product_id
  OFFSET GREATEST(_offset, 0)
  LIMIT  GREATEST(_limit, 1);
$function$;

COMMIT;
