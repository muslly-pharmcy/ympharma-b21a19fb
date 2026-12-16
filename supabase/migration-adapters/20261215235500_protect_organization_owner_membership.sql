DO $membership_scope$
DECLARE v_table oid := to_regclass('public.organization_members');
BEGIN
  IF v_table IS NULL OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid=v_table AND relrowsecurity)
    OR (SELECT count(*) FROM pg_policy WHERE polrelid=v_table AND polpermissive AND polcmd IN ('*','a','w','d')) <> 3
    OR (SELECT count(*) FROM pg_policy WHERE polrelid=v_table AND polpermissive
      AND ((polname='members_insert_admin' AND polcmd='a')
        OR (polname='members_update_admin' AND polcmd='w')
        OR (polname='members_delete_admin' AND polcmd='d'))) <> 3 THEN
    RAISE EXCEPTION 'Unexpected organization membership policy layout; no changes applied';
  END IF;
END;
$membership_scope$;

-- An active owner may manage owners. Active admins retain non-owner management.
ALTER POLICY members_insert_admin ON public.organization_members
  WITH CHECK (public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner','admin']::text[])
    AND (role IS DISTINCT FROM 'owner'::public.org_role OR
         public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner']::text[])));

ALTER POLICY members_update_admin ON public.organization_members
  TO authenticated
  USING (public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner','admin']::text[])
    AND (role IS DISTINCT FROM 'owner'::public.org_role OR
         public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner']::text[])))
  WITH CHECK (public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner','admin']::text[])
    AND (role IS DISTINCT FROM 'owner'::public.org_role OR
         public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner']::text[])));

ALTER POLICY members_delete_admin ON public.organization_members
  TO authenticated
  USING (public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner','admin']::text[])
    AND (role IS DISTINCT FROM 'owner'::public.org_role OR
         public.has_org_role(organization_id, (SELECT auth.uid()), ARRAY['owner']::text[])));

-- Signed-out callers already cannot execute has_org_role; scope the read policy to signed-in users explicitly.
ALTER POLICY members_select_own_or_admin ON public.organization_members TO authenticated;
