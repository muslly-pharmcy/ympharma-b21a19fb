/** Real PostgreSQL WASM, synthetic empty functions and registry only. No remote DB. */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const tooling = process.env.PG_TEST_TOOLING_ROOT;
if (!tooling) throw new Error('PG_TEST_TOOLING_ROOT must refer to isolated pinned PGlite tooling');
const require = createRequire(resolve(tooling, 'package.json'));
const { PGlite } = require('@electric-sql/pglite');
const repo = new URL('../../', import.meta.url);
const historical = readFileSync(new URL('supabase/migrations/20260721074523_5f0ce8ea-fd9f-46fe-ab7a-afd756c4331c.sql', repo), 'utf8');
const migration = readFileSync(new URL('./privileged-registry-repair-candidate.sql', import.meta.url), 'utf8');
const initialRegistry = historical.split('-- 3. Enrich hc_doctors')[0];
assert.ok(initialRegistry.includes('CREATE OR REPLACE VIEW public.v_privileged_definer_grants'));
const missingSql = `
SELECT r.function_signature FROM public.privileged_definer_functions r
LEFT JOIN public.v_privileged_definer_grants g USING (function_signature)
WHERE g.function_signature IS NULL OR NOT g.is_security_definer
ORDER BY r.function_signature
`;
const anonymousSql = `
SELECT r.function_signature FROM public.privileged_definer_functions r
JOIN public.v_privileged_definer_grants g USING (function_signature)
WHERE g.anon_can_execute OR NOT g.search_path_locked ORDER BY r.function_signature
`;
const synthetic = `
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE SCHEMA auth;
CREATE TYPE public.app_role AS ENUM ('admin','owner');
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql AS $$SELECT NULL::uuid$$;
CREATE FUNCTION public.has_role(uuid,public.app_role) RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
CREATE FUNCTION public.approve_classification(_id uuid, _edits jsonb DEFAULT '{}'::jsonb) RETURNS boolean
  LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$SELECT true$$;
CREATE FUNCTION public.cancel_transfer(_transfer_id uuid,_reason text DEFAULT NULL) RETURNS text
  LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public,pg_temp AS $$SELECT 'fixture'::text$$;
CREATE FUNCTION public.bootstrap_owner() RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$SELECT true$$;
CREATE FUNCTION public.apply_retention_policies() RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path=public AS $$SELECT true$$;
CREATE FUNCTION public.hc_doctors_protect_self_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$BEGIN RETURN NEW; END$$;
CREATE FUNCTION public.profiles_protect_self_update() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$BEGIN RETURN NEW; END$$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb),public.cancel_transfer(uuid,text) TO authenticated,service_role;
`;
const getRows = async (db, sql) => (await db.query(sql)).rows;
const signatures = rows => rows.map(r => r.function_signature);
const missing = async db => signatures(await getRows(db, missingSql));
const registryRows = async db => getRows(db, 'SELECT function_signature,reason,created_at::text AS created_at FROM public.privileged_definer_functions ORDER BY function_signature');
const aclRows = async db => getRows(db, `SELECT p.oid, p.proacl::text, p.proconfig::text, p.prosecdef
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' ORDER BY p.oid`);
const viewAcl = async db => getRows(db, `SELECT relacl::text, relowner, reloptions::text FROM pg_class WHERE oid='public.v_privileged_definer_grants'::regclass`);
const stale = ['public.approve_classification(uuid)','public.cancel_transfer(uuid)'];
const replacements = new Map([
  [stale[0], 'public.approve_classification(uuid, jsonb)'],
  [stale[1], 'public.cancel_transfer(uuid, text)'],
]);
const db = new PGlite();
try {
  await db.exec(synthetic);
  await db.exec(initialRegistry);
  await db.exec('ALTER VIEW public.v_privileged_definer_grants SET (security_invoker = true)');
  const version = await getRows(db,'SHOW server_version');
  console.log('POSTGRES', JSON.stringify(version));
  const before = await registryRows(db);
  const beforeAcl = await aclRows(db);
  const beforeViewAcl = await viewAcl(db);
  assert.deepEqual(await missing(db), stale);
  assert.equal(before.length,6);
  console.log('REPRODUCED: 2/6 missing matches under legacy registry/view; old inner join returns no unsafe grants');
  assert.equal((await getRows(db, anonymousSql)).length,0);

  // Fail closed on production identity drift, and prove partial changes roll back.
  await db.exec('ALTER FUNCTION public.cancel_transfer(uuid,text) RENAME TO fixture_cancel_transfer');
  await assert.rejects(db.exec(migration),/Unexpected privileged registry identity drift/);
  await db.exec('ROLLBACK');
  assert.deepEqual(await registryRows(db),before);
  await db.exec('ALTER FUNCTION public.fixture_cancel_transfer(uuid,text) RENAME TO cancel_transfer');
  console.log('PASS: missing target aborts and preserves legacy registry');

  await db.exec(migration);
  assert.deepEqual(await missing(db),[]);
  assert.equal((await getRows(db, anonymousSql)).length,0);
  const projected = before.map(r => ({...r,function_signature:replacements.get(r.function_signature)??r.function_signature}));
  assert.deepEqual(await registryRows(db),projected);
  assert.deepEqual(await aclRows(db), beforeAcl);
  assert.deepEqual(await viewAcl(db), beforeViewAcl);
  console.log('PASS: 6/6 canonical matches; reasons/timestamps/function ACLs/view ACLs and owner unchanged');

  await db.exec(migration);
  assert.deepEqual(await registryRows(db),projected);
  assert.deepEqual(await aclRows(db),beforeAcl);
  console.log('PASS: rerun idempotent');

  // Regression checks must reject missing identifiers and prohibited ACLs.
  await db.exec('ALTER FUNCTION public.approve_classification(uuid,jsonb) RENAME TO fixture_missing');
  assert.deepEqual(await missing(db),['public.approve_classification(uuid, jsonb)']);
  await db.exec('ALTER FUNCTION public.fixture_missing(uuid,jsonb) RENAME TO approve_classification');
  await db.exec('GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO anon');
  assert.deepEqual(signatures(await getRows(db,anonymousSql)),['public.cancel_transfer(uuid, text)']);
  await db.exec('REVOKE EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) FROM anon');
  assert.deepEqual(await missing(db),[]);
  assert.deepEqual(await aclRows(db),beforeAcl);
  console.log('PASS: detects missing real function and newly exposed anon EXECUTE (synthetic only)');
  console.log('PASS: candidate registry verification; no production connection, no application function calls');
} finally {
  await db.close();
}
