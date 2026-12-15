BEGIN;

CREATE OR REPLACE FUNCTION public.cancel_transfer(
  _transfer_id uuid,
  _reason      text DEFAULT NULL
) RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $$
DECLARE
  t public.inventory_transfers%ROWTYPE;
  v_actor uuid := auth.uid();
  v_service boolean := session_user = 'service_role'
    OR COALESCE(pg_catalog.current_setting('role', true), '') = 'service_role';
BEGIN
  -- Match the current inventory-transfer branch policy for ordinary callers.
  -- Do not disclose whether an out-of-scope transfer exists.
  IF NOT v_service AND (v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM public.inventory_transfers it WHERE it.id = _transfer_id AND (
      public.is_owner_or_admin(v_actor)
      OR public.has_branch_access(v_actor, it.source_branch_id)
      OR public.has_branch_access(v_actor, it.destination_branch_id)
    )
  )) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- Serialize all reserve/release/commit/cancel ops for this transfer.
  PERFORM pg_advisory_xact_lock(hashtextextended(_transfer_id::text, 0));

  SELECT * INTO t
    FROM public.inventory_transfers
   WHERE id = _transfer_id
   FOR UPDATE;
  IF NOT FOUND THEN
    IF NOT v_service THEN RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501'; END IF;
    RAISE EXCEPTION 'transfer % not found', _transfer_id USING ERRCODE = 'P0002';
  END IF;

  -- Recheck on the locked row in case the assigned branch changed.
  IF NOT v_service AND NOT COALESCE(
    public.is_owner_or_admin(v_actor)
    OR public.has_branch_access(v_actor, t.source_branch_id)
    OR public.has_branch_access(v_actor, t.destination_branch_id), false
  ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  -- Idempotent re-entry: safe to retry, never releases twice.
  IF t.status = 'CANCELLED' THEN
    RETURN 'SKIPPED_DUPLICATE';
  END IF;

  IF t.status IN ('COMPLETED','REJECTED') THEN
    RAISE EXCEPTION 'cannot cancel transfer in terminal state %', t.status
      USING ERRCODE = 'check_violation';
  END IF;

  -- Release reservation only if one is actually held. The release fn is
  -- itself idempotent and returns SKIPPED_NO_RESERVATION otherwise.
  IF t.status IN ('RESERVED','PICKING','PACKED') THEN
    PERFORM public.release_transfer_reservation(_transfer_id, COALESCE(_reason, 'cancelled'));
  END IF;

  UPDATE public.inventory_transfers
     SET status = 'CANCELLED',
         reason = COALESCE(_reason, reason)
   WHERE id = _transfer_id;
  -- trg_transfer_status_guard_upd writes the audit row + agent_events.

  RETURN 'OK_CANCELLED';
END
$$;

-- The release helper is an internal primitive, not a client entry point.
REVOKE EXECUTE ON FUNCTION public.release_transfer_reservation(uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.release_transfer_reservation(uuid, text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.cancel_transfer(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid, text) TO authenticated, service_role;

DO $verify$
BEGIN
  IF has_function_privilege('anon', 'public.cancel_transfer(uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('authenticated', 'public.cancel_transfer(uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.cancel_transfer(uuid,text)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.release_transfer_reservation(uuid,text)', 'EXECUTE')
     OR has_function_privilege('authenticated', 'public.release_transfer_reservation(uuid,text)', 'EXECUTE')
     OR NOT has_function_privilege('service_role', 'public.release_transfer_reservation(uuid,text)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Unexpected inventory transfer API grants';
  END IF;
END;
$verify$;

COMMIT;
