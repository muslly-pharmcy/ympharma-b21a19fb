SET LOCAL search_path = public, pg_catalog;

DO $pn_scope$
BEGIN
  IF EXISTS (
    SELECT 1 FROM (VALUES ('pn_pharmacies',4), ('pn_pharmacy_hours',2), ('pn_pharmacy_stock',2), ('pn_transfer_requests',3), ('pn_verification_requests',3)) AS e(tbl, n_expected)
    LEFT JOIN pg_class c ON c.oid=to_regclass('public.'||e.tbl)
    WHERE c.oid IS NULL OR NOT c.relrowsecurity OR
      (SELECT count(*) FROM pg_policy p WHERE p.polrelid=c.oid AND p.polpermissive) <> e.n_expected
  ) OR EXISTS (
    SELECT 1 FROM (VALUES
      ('pn_pharmacies', 'pn_pharmacies_org_read', 'r', $old$((organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM organization_members m
  WHERE ((m.organization_id = pn_pharmacies.organization_id) AND (m.user_id = auth.uid())))))$old$, NULL),
      ('pn_pharmacies', 'pn_pharmacies_org_write', '*', $old$((organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM organization_members m
  WHERE ((m.organization_id = pn_pharmacies.organization_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))))$old$, $old$((organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM organization_members m
  WHERE ((m.organization_id = pn_pharmacies.organization_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))))$old$),
      ('pn_pharmacy_hours', 'pn_hours_org_write', '*', $old$(EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_hours.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))$old$, $old$(EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_hours.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))$old$),
      ('pn_pharmacy_stock', 'pn_stock_org_write', '*', $old$(EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_stock.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role, 'pharmacist'::org_role])))))$old$, $old$(EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_stock.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role, 'pharmacist'::org_role])))))$old$),
      ('pn_transfer_requests', 'pn_tr_involved_read', 'r', $old$(has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = ANY (ARRAY[pn_transfer_requests.from_pharmacy_id, pn_transfer_requests.to_pharmacy_id])) AND (m.user_id = auth.uid())))))$old$, NULL),
      ('pn_transfer_requests', 'pn_tr_involved_update', 'w', $old$(has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = ANY (ARRAY[pn_transfer_requests.from_pharmacy_id, pn_transfer_requests.to_pharmacy_id])) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))))$old$, $old$(has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = ANY (ARRAY[pn_transfer_requests.from_pharmacy_id, pn_transfer_requests.to_pharmacy_id])) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))))$old$),
      ('pn_transfer_requests', 'pn_tr_involved_write', 'a', NULL, $old$((requested_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_transfer_requests.from_pharmacy_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role, 'pharmacist'::org_role]))))))$old$),
      ('pn_verification_requests', 'pn_ver_org_insert', 'a', NULL, $old$((submitted_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_verification_requests.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))))$old$),
      ('pn_verification_requests', 'pn_ver_org_read', 'r', $old$((EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_verification_requests.pharmacy_id) AND (m.user_id = auth.uid())))) OR has_role(auth.uid(), 'admin'::app_role))$old$, NULL)
    ) AS e(tbl, name, cmd, old_using, old_check)
    LEFT JOIN pg_policy p ON p.polrelid=to_regclass('public.'||e.tbl) AND p.polname=e.name
    WHERE p.oid IS NULL OR NOT p.polpermissive OR p.polcmd::text IS DISTINCT FROM e.cmd
      OR pg_get_expr(p.polqual,p.polrelid) IS DISTINCT FROM e.old_using
      OR pg_get_expr(p.polwithcheck,p.polrelid) IS DISTINCT FROM e.old_check
  ) THEN
    RAISE EXCEPTION 'Unexpected pharmacy network policy baseline; no changes applied';
  END IF;
END;
$pn_scope$;

ALTER POLICY pn_pharmacies_org_read ON public.pn_pharmacies
  USING (((organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM organization_members m
  WHERE ((m.organization_id = pn_pharmacies.organization_id) AND (m.user_id = auth.uid()) AND (m.status = 'active'))))));

ALTER POLICY pn_pharmacies_org_write ON public.pn_pharmacies
  USING (((organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM organization_members m
  WHERE ((m.organization_id = pn_pharmacies.organization_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))))
  WITH CHECK (((organization_id IS NOT NULL) AND (EXISTS ( SELECT 1
   FROM organization_members m
  WHERE ((m.organization_id = pn_pharmacies.organization_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))));

ALTER POLICY pn_hours_org_write ON public.pn_pharmacy_hours
  USING ((EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_hours.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_hours.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role]))))));

ALTER POLICY pn_stock_org_write ON public.pn_pharmacy_stock
  USING ((EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_stock.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role, 'pharmacist'::org_role]))))))
  WITH CHECK ((EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_pharmacy_stock.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role, 'pharmacist'::org_role]))))));

ALTER POLICY pn_tr_involved_read ON public.pn_transfer_requests
  USING ((has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = ANY (ARRAY[pn_transfer_requests.from_pharmacy_id, pn_transfer_requests.to_pharmacy_id])) AND (m.user_id = auth.uid()) AND (m.status = 'active'))))));

ALTER POLICY pn_tr_involved_update ON public.pn_transfer_requests
  TO authenticated
  USING ((has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = ANY (ARRAY[pn_transfer_requests.from_pharmacy_id, pn_transfer_requests.to_pharmacy_id])) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))))
  WITH CHECK ((has_role(auth.uid(), 'admin'::app_role) OR (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = ANY (ARRAY[pn_transfer_requests.from_pharmacy_id, pn_transfer_requests.to_pharmacy_id])) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))));

ALTER POLICY pn_tr_involved_write ON public.pn_transfer_requests
  WITH CHECK (((requested_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_transfer_requests.from_pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role, 'pharmacist'::org_role])))))));

ALTER POLICY pn_ver_org_insert ON public.pn_verification_requests
  WITH CHECK (((submitted_by = auth.uid()) AND (EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_verification_requests.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active') AND (m.role = ANY (ARRAY['owner'::org_role, 'admin'::org_role, 'manager'::org_role])))))));

ALTER POLICY pn_ver_org_read ON public.pn_verification_requests
  USING (((EXISTS ( SELECT 1
   FROM (pn_pharmacies p
     JOIN organization_members m ON ((m.organization_id = p.organization_id)))
  WHERE ((p.id = pn_verification_requests.pharmacy_id) AND (m.user_id = auth.uid()) AND (m.status = 'active')))) OR has_role(auth.uid(), 'admin'::app_role)));
