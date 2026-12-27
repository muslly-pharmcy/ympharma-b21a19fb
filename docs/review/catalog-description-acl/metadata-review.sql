-- READ-ONLY METADATA PROPOSAL: not executed. Review independently before use.
BEGIN READ ONLY;
SELECT r.rolname, r.rolsuper, r.rolbypassrls,
       has_table_privilege(r.oid,c.oid,'SELECT') AS effective_table_select,
       pg_has_role(r.oid,c.relowner,'USAGE') AS effective_owner_role,
       a.attname AS column_name,
       has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') AS effective_column_select
FROM pg_class c JOIN pg_attribute a ON a.attrelid=c.oid CROSS JOIN pg_roles r
WHERE c.oid='public.catalog_products'::regclass AND a.attnum>0 AND NOT a.attisdropped
AND r.rolname IN ('anon','authenticated','service_role') ORDER BY r.rolname,a.attnum;

SELECT 'table' AS level,NULL::name AS column_name,
       CASE WHEN e.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(e.grantee) END AS grantee,
       pg_get_userbyid(e.grantor) AS grantor,e.privilege_type,e.is_grantable
FROM pg_class c CROSS JOIN LATERAL aclexplode(coalesce(c.relacl,acldefault('r',c.relowner))) e
WHERE c.oid='public.catalog_products'::regclass
UNION ALL
SELECT 'column',a.attname,CASE WHEN e.grantee=0 THEN 'PUBLIC' ELSE pg_get_userbyid(e.grantee) END,
       pg_get_userbyid(e.grantor),e.privilege_type,e.is_grantable
FROM pg_attribute a CROSS JOIN LATERAL aclexplode(a.attacl) e
WHERE a.attrelid='public.catalog_products'::regclass AND a.attnum>0 AND NOT a.attisdropped;

SELECT member.rolname AS api_role,inherited.rolname AS effective_member_of
FROM pg_roles member CROSS JOIN pg_roles inherited
WHERE member.rolname IN ('anon','authenticated','service_role') AND member.oid<>inherited.oid
AND pg_has_role(member.oid,inherited.oid,'USAGE');
SELECT c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) AS owner
FROM pg_class c WHERE c.oid='public.catalog_products'::regclass;
SELECT policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='public' AND tablename='catalog_products';

-- Recursively inventory dependent proxy views, including materializations.
WITH RECURSIVE dependent(oid) AS (
 SELECT 'public.catalog_products'::regclass::oid
 UNION
 SELECT rw.ev_class FROM dependent src
 JOIN pg_depend d ON d.refclassid='pg_class'::regclass AND d.refobjid=src.oid
 JOIN pg_rewrite rw ON d.classid='pg_rewrite'::regclass AND d.objid=rw.oid
 JOIN pg_class vc ON vc.oid=rw.ev_class
 WHERE vc.relkind IN ('v','m') AND rw.ev_class<>src.oid
)
SELECT n.nspname,c.relname,c.relkind,c.reloptions,pg_get_userbyid(c.relowner) AS owner,
       has_any_column_privilege('anon',c.oid,'SELECT') AS anon_read,
       has_any_column_privilege('authenticated',c.oid,'SELECT') AS authenticated_read,
       pg_get_viewdef(c.oid,true) ~* '(description_ar|description_en)' AS mentions_named_prose
FROM dependent d JOIN pg_class c ON c.oid=d.oid JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind IN ('v','m');

-- Candidate routine wrappers; not exhaustive for dynamic SQL or indirect calls.
SELECT n.nspname,p.proname,pg_get_function_identity_arguments(p.oid) AS args,
       p.prosecdef,pg_get_userbyid(p.proowner) AS owner,
       has_function_privilege('anon',p.oid,'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_execute,
       p.prosrc ~* '(description_ar|description_en)' AS mentions_named_prose
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname NOT IN ('information_schema','pg_catalog')
AND (p.prosrc ~* '(catalog_products|description_ar|description_en)'
 OR p.prorettype=(SELECT reltype FROM pg_class WHERE oid='public.catalog_products'::regclass)
 OR EXISTS(SELECT 1 FROM pg_depend d WHERE d.classid='pg_proc'::regclass AND d.objid=p.oid
            AND d.refclassid='pg_class'::regclass AND d.refobjid='public.catalog_products'::regclass));
SELECT t.tgname,t.tgrelid::regclass AS relation,t.tgfoid::regprocedure AS routine,t.tgenabled
FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
WHERE NOT t.tgisinternal AND (t.tgrelid='public.catalog_products'::regclass OR
 p.prosrc ~* '(catalog_products|description_ar|description_en)');
ROLLBACK;
