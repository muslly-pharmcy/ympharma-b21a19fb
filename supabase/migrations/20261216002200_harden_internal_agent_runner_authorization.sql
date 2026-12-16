BEGIN;

-- Keep the known internal scheduler and admin paths; missing identity never authorizes a browser caller.
CREATE OR REPLACE FUNCTION public.run_all_agents_now()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'public', 'pg_temp'
AS $function$
DECLARE v_results jsonb := '{}'::jsonb;
        v_agents text[] := ARRAY['ceo','cto','sales','inventory','operations','marketing','cx','bi'];
        v_a text; v_run_id uuid; v_start timestamptz; v_res jsonb;
BEGIN
  IF NOT (
    COALESCE(pg_catalog.current_setting('role', true), '') = 'service_role'
    OR (session_user IN ('postgres','service_role')
        AND COALESCE(pg_catalog.current_setting('role', true), 'none') IN ('none','postgres','service_role'))
    OR ((SELECT auth.uid()) IS NOT NULL AND COALESCE(
          public.has_role((SELECT auth.uid()),'owner') OR public.has_role((SELECT auth.uid()),'admin'), false))
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  FOREACH v_a IN ARRAY v_agents LOOP
    v_start := clock_timestamp();
    INSERT INTO public.agent_runs(agent, kind, status, started_at)
      VALUES (v_a::public.valid_agent_modes, 'manual', 'running', v_start)
      RETURNING id INTO v_run_id;
    BEGIN
      v_res := CASE v_a
        WHEN 'ceo' THEN public.run_ceo_worker()
        WHEN 'cto' THEN public.run_cto_worker()
        WHEN 'sales' THEN public.run_sales_worker()
        WHEN 'inventory' THEN public.run_inventory_worker()
        WHEN 'operations' THEN public.run_operations_worker()
        WHEN 'marketing' THEN public.run_marketing_worker()
        WHEN 'cx' THEN public.run_cx_worker()
        WHEN 'bi' THEN public.run_bi_worker()
      END;
      UPDATE public.agent_runs SET status='ok', finished_at=now(),
        summary = v_res->>'summary', details = v_res,
        findings_count = (v_res->>'findings_count')::int,
        recommendations_count = (v_res->>'recommendations_count')::int,
        execution_time_ms = EXTRACT(MILLISECONDS FROM (clock_timestamp()-v_start))::int
      WHERE id = v_run_id;
      v_results := v_results || jsonb_build_object(v_a, v_res);
    EXCEPTION WHEN OTHERS THEN
      UPDATE public.agent_runs SET status='error', finished_at=now(),
        summary = SQLERRM,
        execution_time_ms = EXTRACT(MILLISECONDS FROM (clock_timestamp()-v_start))::int
      WHERE id = v_run_id;
      v_results := v_results || jsonb_build_object(v_a, jsonb_build_object('error', SQLERRM));
    END;
  END LOOP;
  RETURN jsonb_build_object('ok', true, 'results', v_results, 'ran_at', now());
END $function$;

COMMIT;
