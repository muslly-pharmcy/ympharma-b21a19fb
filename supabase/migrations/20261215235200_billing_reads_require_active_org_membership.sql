BEGIN;

-- Keep admin access and existing write policies. Restrict only organization reads.
DO $billing_read_scope$
DECLARE
  v_table text;
  v_expected text;
  v_admin text;
  v_oid oid;
BEGIN
  FOREACH v_table IN ARRAY ARRAY['billing_subscriptions','billing_invoices'] LOOP
    v_expected := CASE WHEN v_table = 'billing_subscriptions'
      THEN 'billing_subs_org_read' ELSE 'billing_inv_org_read' END;
    v_admin := CASE WHEN v_table = 'billing_subscriptions'
      THEN 'billing_subs_admin_write' ELSE 'billing_inv_admin_write' END;
    v_oid := to_regclass('public.' || v_table);
    IF v_oid IS NULL OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=v_oid AND relrowsecurity)
       OR (SELECT count(*) FROM pg_policy WHERE polrelid=v_oid AND polpermissive AND polcmd IN ('r','*')) <> 2
       OR NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid=v_oid AND polname=v_expected AND polcmd='r'
          AND polpermissive AND polroles=ARRAY['authenticated'::regrole::oid])
       OR NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid=v_oid AND polname=v_admin AND polcmd='*'
          AND polpermissive AND polroles=ARRAY['authenticated'::regrole::oid]
          AND regexp_replace(replace(pg_get_expr(polqual,polrelid),'public.',''),
            '[[:space:]()]','','g') = 'has_roleauth.uid,''admin''::app_role') THEN
      RAISE EXCEPTION 'Unexpected billing read policy layout on %; no changes applied', v_table;
    END IF;
  END LOOP;
END;
$billing_read_scope$;

ALTER POLICY billing_subs_org_read ON public.billing_subscriptions USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR (organization_id IS NOT NULL AND EXISTS (
    SELECT 1 FROM public.organization_members m
    WHERE m.organization_id = billing_subscriptions.organization_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  ))
);

ALTER POLICY billing_inv_org_read ON public.billing_invoices USING (
  public.has_role((SELECT auth.uid()), 'admin'::public.app_role)
  OR EXISTS (
    SELECT 1
    FROM public.billing_subscriptions s
    JOIN public.organization_members m ON m.organization_id = s.organization_id
    WHERE s.id = billing_invoices.subscription_id
      AND m.user_id = (SELECT auth.uid()) AND m.status = 'active'
  )
);

COMMIT;
