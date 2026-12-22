-- Staged only; requires the canonical privileged registry repair first.
-- Capture actual direct ACL metadata before/after each GRANT/REVOKE statement.
-- No application function grants, roles or ownership are changed.
BEGIN;

DO $precheck$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_event_trigger t
    JOIN pg_catalog.pg_proc p ON p.oid = t.evtfoid
    WHERE t.evtname = 'trg_audit_privileged_grants'
      AND t.evtevent = 'ddl_command_end' AND t.evtenabled = 'O'
      AND t.evttags @> ARRAY['GRANT','REVOKE']::text[]
      AND pg_catalog.cardinality(t.evttags) = 2
      AND p.oid = 'public.audit_privileged_grant_changes()'::regprocedure
      AND pg_catalog.pg_get_userbyid(p.proowner) = current_user
  ) THEN
    RAISE EXCEPTION 'Existing event trigger/owner is not the expected grant audit contract';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.privileged_definer_functions)
     OR EXISTS (
       SELECT 1 FROM public.privileged_definer_functions r
       LEFT JOIN public.v_privileged_definer_grants g USING (function_signature)
       WHERE g.function_signature IS NULL OR NOT g.is_security_definer
          OR g.anon_can_execute OR NOT g.search_path_locked
     )
  THEN RAISE EXCEPTION 'Apply and verify canonical registry repair first';
  END IF;
END;
$precheck$;

-- One transient row per backend for the active statement only. Insert, audit
-- and delete are transactional. A nested/missing capture aborts, never guesses.
CREATE TABLE public.privileged_grant_statement_snapshot (
  backend_pid integer PRIMARY KEY,
  transaction_id text NOT NULL,
  command_tag text NOT NULL CHECK (command_tag IN ('GRANT','REVOKE')),
  acl_state jsonb NOT NULL
);
ALTER TABLE public.privileged_grant_statement_snapshot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.privileged_grant_statement_snapshot FROM PUBLIC, anon, authenticated, service_role;

-- SECURITY INVOKER helper is only callable by the existing audit owner.
-- Canonicalize default ACLs as actual privileges, and sort exploded entries so
-- array order/null-to-default representation cannot fabricate audit events.
CREATE FUNCTION public.privileged_grant_acl_state()
RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog, public, pg_temp
AS $helper$
DECLARE
  v_state jsonb;
  v_expected integer;
  v_resolved integer;
BEGIN
  WITH registry AS (
    SELECT r.function_signature, p.oid, p.proacl, p.proowner
    FROM public.privileged_definer_functions r
    JOIN pg_catalog.pg_proc p ON p.oid = pg_catalog.to_regprocedure(r.function_signature)
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
    WHERE p.prosecdef AND n.nspname = 'public'
      AND r.function_signature = pg_catalog.format('%I.%I(%s)', n.nspname, p.proname, pg_catalog.oidvectortypes(p.proargtypes))
  )
  SELECT pg_catalog.count(*), pg_catalog.jsonb_object_agg(
    r.function_signature,
    pg_catalog.jsonb_build_object('oid', r.oid,
      'acl', COALESCE((
        SELECT pg_catalog.jsonb_agg(
          pg_catalog.jsonb_build_array(a.grantor, a.grantee, a.privilege_type, a.is_grantable)
          ORDER BY a.grantor, a.grantee, a.privilege_type, a.is_grantable
        )
        FROM pg_catalog.aclexplode(COALESCE(r.proacl, pg_catalog.acldefault('f', r.proowner))) a
      ), '[]'::jsonb))
  )
  INTO v_resolved, v_state
  FROM registry r;
  SELECT count(*) INTO v_expected FROM public.privileged_definer_functions;
  IF v_expected = 0 OR v_expected <> v_resolved OR v_state IS NULL THEN
    RAISE EXCEPTION 'Incomplete privileged grant audit registry';
  END IF;
  RETURN v_state;
END;
$helper$;
REVOKE ALL ON FUNCTION public.privileged_grant_acl_state() FROM PUBLIC, anon, authenticated, service_role;

CREATE FUNCTION public.capture_privileged_grant_statement()
RETURNS event_trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $capture$
BEGIN
  -- Serialize GRANT/REVOKE statements from BEFORE until transaction end.
  -- Does not serialize other types of DDL; coordinate schema maintenance.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'al-musaly/privileged-grant-audit/statement-v1', 0));
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_event_trigger t
    WHERE t.evtname = 'trg_audit_privileged_grants'
      AND t.evtevent = 'ddl_command_end' AND t.evtenabled = 'O'
      AND t.evttags @> ARRAY[TG_TAG]::text[]
      AND t.evtfoid = 'public.audit_privileged_grant_changes()'::regprocedure
  ) THEN
    RAISE EXCEPTION 'Missing enabled privileged grant statement audit';
  END IF;
  INSERT INTO public.privileged_grant_statement_snapshot
    (backend_pid, transaction_id, command_tag, acl_state)
  VALUES (pg_catalog.pg_backend_pid(), pg_catalog.pg_current_xact_id()::text,
          TG_TAG, public.privileged_grant_acl_state());
END;
$capture$;
REVOKE ALL ON FUNCTION public.capture_privileged_grant_statement() FROM PUBLIC, anon, authenticated, service_role;

DO $verify$
BEGIN
  IF EXISTS (
    SELECT 1 FROM unnest(ARRAY['anon','authenticated','service_role']) AS role_name
    WHERE pg_catalog.has_table_privilege(role_name, 'public.privileged_grant_statement_snapshot', 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
       OR pg_catalog.has_function_privilege(role_name, 'public.capture_privileged_grant_statement()', 'EXECUTE')
       OR pg_catalog.has_function_privilege(role_name, 'public.privileged_grant_acl_state()', 'EXECUTE')
  ) THEN
    RAISE EXCEPTION 'Privileged event audit internals unexpectedly accessible';
  END IF;
  -- The newly introduced audit internals must remain owner-only, even after a
  -- future broad GRANT. Refuse such a grant rather than silently exposing state.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) a
    WHERE c.oid = 'public.privileged_grant_statement_snapshot'::regclass
      AND a.grantee <> c.relowner
    UNION ALL
    SELECT 1 FROM pg_catalog.pg_proc p
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    WHERE p.oid IN ('public.capture_privileged_grant_statement()'::regprocedure,
                    'public.privileged_grant_acl_state()'::regprocedure)
      AND a.grantee <> p.proowner
  ) THEN
    RAISE EXCEPTION 'Privileged grant audit internals must remain owner-only';
  END IF;
  PERFORM public.privileged_grant_acl_state();
END;
$verify$;

-- Preserve the original function owner and existing ACL. The legacy event
-- trigger remains in place; only its handler body is replaced.
CREATE OR REPLACE FUNCTION public.audit_privileged_grant_changes()
RETURNS event_trigger
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
AS $audit$
DECLARE
  v_before jsonb;
  v_after jsonb;
  v_signature text;
  v_entry jsonb;
BEGIN
  DELETE FROM public.privileged_grant_statement_snapshot
  WHERE backend_pid = pg_catalog.pg_backend_pid()
    AND transaction_id = pg_catalog.pg_current_xact_id()::text
    AND command_tag = TG_TAG
  RETURNING acl_state INTO v_before;

  IF NOT FOUND OR v_before IS NULL THEN
    RAISE EXCEPTION 'Missing privileged grant statement capture';
  END IF;
  -- The newly introduced audit internals must remain owner-only, even after a
  -- future broad GRANT. Refuse such a grant rather than silently exposing state.
  IF EXISTS (
    SELECT 1 FROM pg_catalog.pg_class c
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(c.relacl, pg_catalog.acldefault('r', c.relowner))) a
    WHERE c.oid = 'public.privileged_grant_statement_snapshot'::regclass
      AND a.grantee <> c.relowner
    UNION ALL
    SELECT 1 FROM pg_catalog.pg_proc p
    CROSS JOIN LATERAL pg_catalog.aclexplode(COALESCE(p.proacl, pg_catalog.acldefault('f', p.proowner))) a
    WHERE p.oid IN ('public.capture_privileged_grant_statement()'::regprocedure,
                    'public.privileged_grant_acl_state()'::regprocedure)
      AND a.grantee <> p.proowner
  ) THEN
    RAISE EXCEPTION 'Privileged grant audit internals must remain owner-only';
  END IF;
  v_after := public.privileged_grant_acl_state();

  IF (SELECT count(*) FROM pg_catalog.jsonb_object_keys(v_before))
     <> (SELECT count(*) FROM pg_catalog.jsonb_object_keys(v_after)) THEN
    RAISE EXCEPTION 'Privileged registry changed during grant statement';
  END IF;

  FOR v_signature, v_entry IN SELECT key, value FROM pg_catalog.jsonb_each(v_before)
  LOOP
    IF NOT (v_after ? v_signature)
       OR v_entry->'oid' IS DISTINCT FROM v_after->v_signature->'oid' THEN
      RAISE EXCEPTION 'Privileged function identity changed during grant statement';
    END IF;
    IF v_entry->'acl' IS DISTINCT FROM v_after->v_signature->'acl' THEN
      INSERT INTO public.audit_events
        (actor_user_id, organization_id, action, resource_type, payload)
      VALUES (
        COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid),
        '00000000-0000-0000-0000-000000000000'::uuid,
        'privileged_grant_change', 'pg_proc',
        pg_catalog.jsonb_build_object('signature', v_signature, 'command', TG_TAG, 'schema', 'public')
      );
      -- Dashboard only; never enqueue a WhatsApp or external send.
      INSERT INTO public.staff_alerts
        (kind, severity, title, body, entity_type, entity_id, payload, channels, whatsapp_status)
      VALUES (
        'privileged_grant_change', 'critical',
        'تم تغيير صلاحيات دالة محمية',
        pg_catalog.format('%s على %s — يجب مراجعة المهاجرة فوراً.', TG_TAG, v_signature),
        'pg_proc', v_signature,
        pg_catalog.jsonb_build_object('signature', v_signature, 'command', TG_TAG),
        ARRAY['dashboard']::text[], 'skipped'
      );
    END IF;
  END LOOP;
END;
$audit$;

-- Install BEFORE only after all setup privileges have been restricted.
CREATE EVENT TRIGGER trg_capture_privileged_grants
  ON ddl_command_start WHEN TAG IN ('GRANT','REVOKE')
  EXECUTE FUNCTION public.capture_privileged_grant_statement();
COMMIT;
