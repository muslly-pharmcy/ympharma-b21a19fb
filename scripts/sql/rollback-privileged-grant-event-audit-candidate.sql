-- Isolated rollback rehearsal only; reintroduces known legacy audit deficiency.
-- Do not use on production without reviewed change/maintenance approval.
BEGIN;
DO $check$ BEGIN
  IF EXISTS (SELECT 1 FROM public.privileged_grant_statement_snapshot) THEN
    RAISE EXCEPTION 'Unexpected outstanding grant snapshot; investigate before rollback';
  END IF;
END $check$;
DROP EVENT TRIGGER trg_capture_privileged_grants;
CREATE OR REPLACE FUNCTION public.audit_privileged_grant_changes()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r         record;
  sig       text;
  is_locked boolean;
BEGIN
  FOR r IN SELECT * FROM pg_event_trigger_ddl_commands()
           WHERE command_tag IN ('GRANT','REVOKE') AND object_type = 'function'
  LOOP
    sig := r.object_identity;
    SELECT EXISTS (
      SELECT 1 FROM public.privileged_definer_functions WHERE function_signature = sig
    ) INTO is_locked;

    IF is_locked THEN
      INSERT INTO public.audit_events(
        actor_user_id, organization_id, action, resource_type, payload
      ) VALUES (
        COALESCE(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid),
        '00000000-0000-0000-0000-000000000000'::uuid,
        'privileged_grant_change', 'pg_proc',
        jsonb_build_object('signature', sig, 'command', r.command_tag, 'schema', r.schema_name)
      );

      INSERT INTO public.staff_alerts(kind, severity, title, body, entity_type, entity_id, payload)
      VALUES (
        'privileged_grant_change', 'critical',
        'تم تغيير صلاحيات دالة محمية',
        format('%s على %s — يجب مراجعة المهاجرة فوراً.', r.command_tag, sig),
        'pg_proc', sig,
        jsonb_build_object('signature', sig, 'command', r.command_tag)
      );
    END IF;
  END LOOP;
END;
$$;

DROP FUNCTION public.capture_privileged_grant_statement();
DROP FUNCTION public.privileged_grant_acl_state();
DROP TABLE public.privileged_grant_statement_snapshot;
COMMIT;
