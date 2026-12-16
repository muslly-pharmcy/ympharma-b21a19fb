BEGIN;

-- Preserve the existing API, role checks, and service grants; disallow former memberships.
CREATE OR REPLACE FUNCTION public.pn_request_transfer(
  _from_pharmacy_id uuid, _to_pharmacy_id uuid, _catalog_product_id uuid,
  _qty numeric, _reason public.pn_transfer_reason DEFAULT 'shortage', _notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pn_pharmacies p
                 JOIN public.organization_members m ON m.organization_id = p.organization_id
                 WHERE p.id = _from_pharmacy_id AND m.user_id = auth.uid()
                   AND m.status = 'active'
                   AND m.role IN ('owner','admin','manager','pharmacist')) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  -- NOTE: No stock movement. Marketplace / transfer execution intentionally disabled in this phase.
  INSERT INTO public.pn_transfer_requests
    (from_pharmacy_id, to_pharmacy_id, catalog_product_id, qty, reason, notes, requested_by, status)
  VALUES (_from_pharmacy_id, _to_pharmacy_id, _catalog_product_id, _qty, _reason, _notes, auth.uid(), 'pending')
  RETURNING id INTO _id;
  RETURN _id;
END; $$;

CREATE OR REPLACE FUNCTION public.pn_submit_verification(
  _pharmacy_id uuid, _documents jsonb DEFAULT '[]'::jsonb, _notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pn_pharmacies p
                 JOIN public.organization_members m ON m.organization_id = p.organization_id
                 WHERE p.id = _pharmacy_id AND m.user_id = auth.uid()
                   AND m.status = 'active'
                   AND m.role IN ('owner','admin','manager')) THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.pn_verification_requests (pharmacy_id, submitted_by, documents, notes)
  VALUES (_pharmacy_id, auth.uid(), COALESCE(_documents, '[]'::jsonb), _notes)
  RETURNING id INTO _id;
  UPDATE public.pn_pharmacies SET verification_status = 'pending', updated_at = now() WHERE id = _pharmacy_id;
  RETURN _id;
END; $$;

CREATE OR REPLACE FUNCTION public.pn_upsert_stock(
  _pharmacy_id uuid, _catalog_product_id uuid, _availability public.pn_availability,
  _price_yer numeric DEFAULT NULL, _price_visible boolean DEFAULT false,
  _expiry_date date DEFAULT NULL, _notes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE _id uuid;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.pn_pharmacies p
                 JOIN public.organization_members m ON m.organization_id = p.organization_id
                 WHERE p.id = _pharmacy_id AND m.user_id = auth.uid()
                   AND m.status = 'active'
                   AND m.role IN ('owner','admin','manager','pharmacist'))
     AND NOT public.has_role(auth.uid(),'admin') THEN
    RAISE EXCEPTION 'forbidden' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.pn_pharmacy_stock (pharmacy_id, catalog_product_id, availability, price_yer, price_visible, expiry_date, notes)
  VALUES (_pharmacy_id, _catalog_product_id, _availability, _price_yer, _price_visible, _expiry_date, _notes)
  ON CONFLICT (pharmacy_id, catalog_product_id) DO UPDATE
    SET availability = EXCLUDED.availability, price_yer = EXCLUDED.price_yer,
        price_visible = EXCLUDED.price_visible, expiry_date = EXCLUDED.expiry_date,
        notes = EXCLUDED.notes, updated_at = now()
  RETURNING id INTO _id;
  RETURN _id;
END; $$;

COMMIT;
