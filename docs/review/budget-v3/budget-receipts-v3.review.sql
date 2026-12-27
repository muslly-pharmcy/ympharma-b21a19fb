-- REVIEW ONLY; rollback by default. v3 replaces candidate v2 RPC contract; do not deploy or create duplicate tables.
-- Candidate only. Atomic admission and reconciliation for the AI kernel.
-- Deploy alongside the reviewed kernel integration, after explicit budget configuration.
BEGIN;
CREATE TABLE public.air_budget_reservations_v2 (
  id uuid PRIMARY KEY,
  organization_id uuid NOT NULL,
  agent_key text NOT NULL CHECK (agent_key ~ '^[a-z0-9_-]{1,100}$'),
  reserved_tokens int NOT NULL CHECK(reserved_tokens>0),
  reserved_cost_cents int NOT NULL CHECK(reserved_cost_cents>0),
  state text NOT NULL DEFAULT 'reserved' CHECK(state IN('reserved','settled','uncertain','overrun')),
  actual_tokens int CHECK(actual_tokens>=0),
  actual_cost_cents int CHECK(actual_cost_cents>=0),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  UNIQUE(id,organization_id)
);
CREATE TABLE public.air_budget_reservation_lines_v2 (
  reservation_id uuid NOT NULL,
  organization_id uuid NOT NULL,
  budget_id uuid NOT NULL REFERENCES public.air_budgets(id) ON DELETE RESTRICT,
  window_start timestamptz NOT NULL,
  PRIMARY KEY(reservation_id,budget_id),
  FOREIGN KEY(reservation_id,organization_id) REFERENCES public.air_budget_reservations_v2(id,organization_id) ON DELETE RESTRICT
);
ALTER TABLE public.air_budget_reservations_v2 ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.air_budget_reservation_lines_v2 ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.air_budget_reservations_v2,public.air_budget_reservation_lines_v2 FROM PUBLIC,anon,authenticated,service_role;
-- Lock order: all relevant budget rows by ID; concurrent callers never spend the same limit twice.
CREATE FUNCTION public.air_budget_reserve_v3(p_id uuid,p_org uuid,p_agent text,p_tokens integer,p_cost integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE b public.air_budgets%ROWTYPE; r public.air_budget_reservations_v2%ROWTYPE; key text; period_count int; reserve_count int:=0; required_count int:=0; valid_ids uuid[]:=ARRAY[]::uuid[]; current_start timestamptz; now_at timestamptz:=clock_timestamp();
BEGIN
 IF p_id IS NULL OR p_org IS NULL OR p_agent IS NULL OR p_agent !~ '^[a-z0-9_-]{1,100}$' OR p_tokens IS NULL OR p_cost IS NULL OR p_tokens NOT BETWEEN 1 AND 10000000 OR p_cost NOT BETWEEN 1 AND 100000000 THEN RAISE EXCEPTION 'AIR_BUDGET_INVALID_REQUEST'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text,712027));
 SELECT * INTO r FROM public.air_budget_reservations_v2 WHERE id=p_id;
 IF FOUND THEN
   IF r.organization_id<>p_org OR r.agent_key<>p_agent OR r.reserved_tokens<>p_tokens OR r.reserved_cost_cents<>p_cost OR r.state<>'reserved' THEN RAISE EXCEPTION 'AIR_BUDGET_RESERVATION_CONFLICT'; END IF;
   -- A replay must not authorize another model invocation or revive an old hold.
   RETURN jsonb_build_object('contract_version',3,'reserved',false,'replay',true,'id',r.id,'org',r.organization_id,'agent',r.agent_key,'tokens',r.reserved_tokens,'cost_cents',r.reserved_cost_cents,'windows',NULL);
 END IF;
 IF EXISTS(SELECT 1 FROM public.air_budget_reservations_v2 WHERE organization_id=p_org AND state='overrun') THEN RAISE EXCEPTION 'AIR_BUDGET_OVERRUN_REVIEW_REQUIRED';END IF;
 -- Required explicit global AND agent caps. No absence/default-unlimited behavior.
 FOREACH key IN ARRAY ARRAY['global','agent:'||p_agent] LOOP
   SELECT count(*) INTO period_count FROM public.air_budgets WHERE organization_id=p_org AND scope=key AND period IN('daily','monthly') AND is_active AND token_limit IS NOT NULL AND cost_limit_cents IS NOT NULL;
   IF period_count<>2 THEN RAISE EXCEPTION 'AIR_BUDGET_CONFIGURATION_REQUIRED'; END IF;
 END LOOP;
 -- Preflight every applicable window under row lock BEFORE creating/charging any hold.
 FOR b IN SELECT * FROM public.air_budgets WHERE organization_id=p_org AND scope IN('global','agent:'||p_agent) AND (period IN('daily','monthly') OR (period='emergency' AND is_active)) ORDER BY id FOR UPDATE LOOP
   IF NOT b.is_active OR b.token_limit IS NULL OR b.cost_limit_cents IS NULL OR b.token_limit<0 OR b.cost_limit_cents<0 OR b.consumed_tokens<0 OR b.consumed_cost_cents<0 THEN RAISE EXCEPTION 'AIR_BUDGET_CONFIGURATION_REQUIRED'; END IF;
   IF b.window_start>now_at THEN RAISE EXCEPTION 'AIR_BUDGET_INVALID_WINDOW'; END IF;
   current_start:=CASE b.period WHEN 'daily' THEN date_trunc('day',now_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' WHEN 'monthly' THEN date_trunc('month',now_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' ELSE b.window_start END;
   IF b.window_start<current_start THEN
     UPDATE public.air_budgets SET consumed_tokens=0,consumed_cost_cents=0,window_start=current_start WHERE id=b.id;
     b.consumed_tokens:=0;b.consumed_cost_cents:=0;b.window_start:=current_start;
   END IF;
   IF b.consumed_tokens::bigint+p_tokens>b.token_limit OR b.consumed_cost_cents::bigint+p_cost>b.cost_limit_cents THEN RAISE EXCEPTION 'AIR_BUDGET_EXHAUSTED'; END IF;
   reserve_count:=reserve_count+1;valid_ids:=array_append(valid_ids,b.id);
   IF b.period IN('daily','monthly') THEN required_count:=required_count+1;END IF;
 END LOOP;
 IF required_count<>4 THEN RAISE EXCEPTION 'AIR_BUDGET_CONFIGURATION_REQUIRED'; END IF;
 INSERT INTO public.air_budget_reservations_v2(id,organization_id,agent_key,reserved_tokens,reserved_cost_cents) VALUES(p_id,p_org,p_agent,p_tokens,p_cost);
 INSERT INTO public.air_budget_reservation_lines_v2(reservation_id,organization_id,budget_id,window_start)
 SELECT p_id,p_org,id,window_start FROM public.air_budgets WHERE organization_id=p_org AND id=ANY(valid_ids);
 UPDATE public.air_budgets x SET consumed_tokens=x.consumed_tokens+p_tokens,consumed_cost_cents=x.consumed_cost_cents+p_cost
 FROM public.air_budget_reservation_lines_v2 l WHERE l.reservation_id=p_id AND l.organization_id=p_org AND x.id=l.budget_id;
 RETURN jsonb_build_object('contract_version',3,'reserved',true,'replay',false,'id',p_id,'org',p_org,'agent',p_agent,'tokens',p_tokens,'cost_cents',p_cost,'windows',reserve_count);
END$$;
CREATE FUNCTION public.air_budget_finish_v3(p_id uuid,p_org uuid,p_agent text,p_reserved_tokens integer,p_reserved_cost integer,p_tokens integer,p_cost integer,p_usage_known boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE r public.air_budget_reservations_v2%ROWTYPE; b public.air_budgets%ROWTYPE; l public.air_budget_reservation_lines_v2%ROWTYPE; final_state text; token_delta bigint; cost_delta bigint; matched int:=0;
BEGIN
 IF p_id IS NULL OR p_org IS NULL OR p_agent IS NULL OR p_reserved_tokens IS NULL OR p_reserved_cost IS NULL OR p_reserved_tokens<1 OR p_reserved_cost<1 OR p_usage_known IS NULL THEN RAISE EXCEPTION 'AIR_BUDGET_INVALID_COMPLETION'; END IF;
 IF p_usage_known AND (p_tokens IS NULL OR p_cost IS NULL OR p_tokens<0 OR p_cost<0) THEN RAISE EXCEPTION 'AIR_BUDGET_INVALID_COMPLETION'; END IF;
 IF NOT p_usage_known AND (p_tokens IS NOT NULL OR p_cost IS NOT NULL) THEN RAISE EXCEPTION 'AIR_BUDGET_INVALID_COMPLETION'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_org::text,712027));
 SELECT * INTO r FROM public.air_budget_reservations_v2 WHERE id=p_id AND organization_id=p_org FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'AIR_BUDGET_RESERVATION_NOT_FOUND'; END IF;
 IF r.agent_key<>p_agent OR r.reserved_tokens<>p_reserved_tokens OR r.reserved_cost_cents<>p_reserved_cost THEN RAISE EXCEPTION 'AIR_BUDGET_COMPLETION_SCOPE_MISMATCH'; END IF;
 IF r.state<>'reserved' THEN
   IF r.actual_tokens IS NOT DISTINCT FROM p_tokens AND r.actual_cost_cents IS NOT DISTINCT FROM p_cost THEN RETURN jsonb_build_object('contract_version',3,'finished',true,'replay',true,'id',r.id,'org',r.organization_id,'agent',r.agent_key,'reserved_tokens',r.reserved_tokens,'reserved_cost_cents',r.reserved_cost_cents,'actual_tokens',r.actual_tokens,'actual_cost_cents',r.actual_cost_cents,'usage_known',p_usage_known,'state',r.state,'same_window_rows',NULL); END IF;
   RAISE EXCEPTION 'AIR_BUDGET_COMPLETION_CONFLICT';
 END IF;
 final_state:=CASE WHEN NOT p_usage_known THEN 'uncertain' WHEN p_tokens>r.reserved_tokens OR p_cost>r.reserved_cost_cents THEN 'overrun' ELSE 'settled' END;
 -- Unknown provider usage retains the original charge. Never assume zero after a timeout.
 IF p_usage_known THEN
   token_delta:=p_tokens::bigint-r.reserved_tokens;
   cost_delta:=p_cost::bigint-r.reserved_cost_cents;
   FOR l IN SELECT * FROM public.air_budget_reservation_lines_v2 WHERE reservation_id=p_id AND organization_id=p_org ORDER BY budget_id LOOP
     SELECT * INTO STRICT b FROM public.air_budgets WHERE id=l.budget_id AND organization_id=p_org FOR UPDATE;
     -- A new UTC period must not be credited/refunded for a prior window's usage.
     IF b.window_start=l.window_start THEN
       IF b.consumed_tokens::bigint+token_delta<0 OR b.consumed_cost_cents::bigint+cost_delta<0 OR b.consumed_tokens::bigint+token_delta>2147483647 OR b.consumed_cost_cents::bigint+cost_delta>2147483647 THEN RAISE EXCEPTION 'AIR_BUDGET_COUNTER_INTEGRITY';END IF;
       UPDATE public.air_budgets SET consumed_tokens=(consumed_tokens::bigint+token_delta)::int,consumed_cost_cents=(consumed_cost_cents::bigint+cost_delta)::int WHERE id=b.id;
       matched:=matched+1;
     END IF;
   END LOOP;
 END IF;
 UPDATE public.air_budget_reservations_v2 SET state=final_state,actual_tokens=p_tokens,actual_cost_cents=p_cost,finished_at=clock_timestamp() WHERE id=p_id;
 RETURN jsonb_build_object('contract_version',3,'finished',true,'replay',false,'id',r.id,'org',r.organization_id,'agent',r.agent_key,'reserved_tokens',r.reserved_tokens,'reserved_cost_cents',r.reserved_cost_cents,'actual_tokens',p_tokens,'actual_cost_cents',p_cost,'usage_known',p_usage_known,'state',final_state,'same_window_rows',matched);
END$$;
REVOKE ALL ON FUNCTION public.air_budget_reserve_v3(uuid,uuid,text,int,int),public.air_budget_finish_v3(uuid,uuid,text,int,int,int,int,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.air_budget_reserve_v3(uuid,uuid,text,int,int),public.air_budget_finish_v3(uuid,uuid,text,int,int,int,int,boolean) TO service_role;
ROLLBACK;
