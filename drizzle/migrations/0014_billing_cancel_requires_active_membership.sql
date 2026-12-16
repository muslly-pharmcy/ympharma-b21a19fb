-- Same API and grants; a removed or suspended manager can no longer cancel a subscription.
CREATE OR REPLACE FUNCTION public.billing_cancel_subscription(_subscription_id uuid, _at_period_end boolean DEFAULT true)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE _org_id uuid;
BEGIN
  SELECT organization_id INTO _org_id FROM public.billing_subscriptions WHERE id = _subscription_id;
  IF NOT COALESCE(public.has_role(auth.uid(),'admin'), false)
     AND NOT EXISTS (
       SELECT 1 FROM public.organization_members m
       WHERE m.organization_id = _org_id AND m.user_id = auth.uid()
         AND m.status = 'active'
         AND m.role IN ('owner','admin','manager')
     ) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;

  IF _at_period_end THEN
    UPDATE public.billing_subscriptions SET cancel_at_period_end = true, updated_at = now() WHERE id = _subscription_id;
  ELSE
    UPDATE public.billing_subscriptions SET status = 'cancelled', cancelled_at = now(), updated_at = now() WHERE id = _subscription_id;
  END IF;

  INSERT INTO public.billing_audit_events (actor_id, action, target_table, target_id, payload)
  VALUES (auth.uid(), 'cancel_subscription', 'billing_subscriptions', _subscription_id, jsonb_build_object('at_period_end',_at_period_end));
END; $function$;
