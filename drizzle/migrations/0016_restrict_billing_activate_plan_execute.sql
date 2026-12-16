REVOKE EXECUTE ON FUNCTION public.billing_activate_plan(public.billing_audience, uuid, text, uuid, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.billing_activate_plan(public.billing_audience, uuid, text, uuid, integer) TO service_role;

DO $verify$
BEGIN
  IF has_function_privilege('authenticated', 'public.billing_activate_plan(public.billing_audience,uuid,text,uuid,integer)', 'EXECUTE')
     OR has_function_privilege('anon', 'public.billing_activate_plan(public.billing_audience,uuid,text,uuid,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'billing_activate_plan is still callable by ordinary accounts';
  END IF;
END
$verify$;