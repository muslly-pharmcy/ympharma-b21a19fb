/** Isolated PostgreSQL WASM fixture; no application data, no remote database. */
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const tooling = process.env.PG_TEST_TOOLING_ROOT;
if (!tooling) throw new Error('PG_TEST_TOOLING_ROOT must refer to isolated pinned PGlite tooling');
const require = createRequire(resolve(tooling, 'package.json'));
const { PGlite } = require('@electric-sql/pglite');
const historical = readFileSync(new URL('../../supabase/migrations/20260721074523_5f0ce8ea-fd9f-46fe-ab7a-afd756c4331c.sql', import.meta.url),'utf8');
const registryRepair = readFileSync(new URL('./privileged-registry-repair-candidate.sql', import.meta.url),'utf8');
const eventRepair = readFileSync(new URL('./privileged-grant-event-audit-candidate.sql', import.meta.url),'utf8');
const initialRegistry = historical.split('-- 3. Enrich hc_doctors')[0];
const oldHandler = historical.slice(historical.indexOf('-- 5. Event trigger'));
assert.ok(oldHandler.includes('CREATE EVENT TRIGGER trg_audit_privileged_grants'));
const synthetic = `
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN;
CREATE ROLE fixture_guest NOLOGIN;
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
CREATE FUNCTION public.fixture_unregistered() RETURNS boolean LANGUAGE sql AS $$SELECT true$$;
REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA public FROM PUBLIC,anon,authenticated,fixture_guest;
GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb),public.cancel_transfer(uuid,text) TO authenticated,service_role;
CREATE TABLE public.audit_events (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_user_id uuid NOT NULL, organization_id uuid NOT NULL,
  action text NOT NULL, resource_type text NOT NULL, payload jsonb NOT NULL
);
CREATE TABLE public.staff_alerts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL,severity text NOT NULL,title text NOT NULL,body text,
  entity_type text,entity_id text,payload jsonb,
  channels text[] NOT NULL DEFAULT ARRAY['dashboard']::text[],
  whatsapp_status text DEFAULT 'pending'
);
`;
const db = new PGlite();
const rows = async sql => (await db.query(sql)).rows;
const protectedAcl = async () => rows(`SELECT p.oid, p.proacl::text, p.proowner
FROM pg_proc p JOIN public.privileged_definer_functions r ON p.oid=to_regprocedure(r.function_signature)
ORDER BY p.oid`);
const events = async () => rows("SELECT payload->>'signature' AS signature,payload->>'command' AS command FROM audit_events ORDER BY id");
const alerts = async () => rows("SELECT entity_id AS signature,payload->>'command' AS command, channels,whatsapp_status FROM staff_alerts ORDER BY id");
const captures = async () => Number((await rows('SELECT count(*) FROM public.privileged_grant_statement_snapshot'))[0].count);
const approve='public.approve_classification(uuid, jsonb)';
const cancel='public.cancel_transfer(uuid, text)';
const expected=[];
const add=(signature,command) => expected.push({signature,command});
async function verifyRecorded() {
  assert.deepEqual(await events(),expected);
  assert.deepEqual(await alerts(),expected.map(v=>({...v,channels:['dashboard'],whatsapp_status:'skipped'})));
  assert.equal(await captures(),0,'no residual statement snapshot');
}
try {
  await db.exec(synthetic);
  await db.exec(initialRegistry);
  await db.exec('ALTER VIEW public.v_privileged_definer_grants SET (security_invoker = true)');
  await db.exec(oldHandler);
  await db.exec('REVOKE ALL ON FUNCTION public.audit_privileged_grant_changes() FROM PUBLIC, anon, authenticated');
  await db.exec(registryRepair);
  await db.exec('GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO fixture_guest');
  await db.exec('REVOKE EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) FROM fixture_guest');
  assert.deepEqual(await events(),[]);
  assert.deepEqual(await alerts(),[]);
  console.log('REPRODUCED: legacy GRANT and REVOKE on registered target recorded no audit');

  const aclBefore = await protectedAcl();
  const oldHandlerAcl = await rows("SELECT proacl::text,proowner FROM pg_proc WHERE oid='public.audit_privileged_grant_changes()'::regprocedure");
  await db.exec(eventRepair);
  assert.deepEqual(await protectedAcl(),aclBefore);
  assert.deepEqual(await rows("SELECT proacl::text,proowner FROM pg_proc WHERE oid='public.audit_privileged_grant_changes()'::regprocedure"),oldHandlerAcl);
  await verifyRecorded();
  console.log('PASS: installation preserved protected function ACLs and original audit handler ACL/owner');

  await db.exec('GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO fixture_guest');
  add(cancel,'GRANT'); await verifyRecorded();
  await db.exec('GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO fixture_guest');
  await verifyRecorded();
  await db.exec('GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb) TO fixture_guest');
  add(approve,'GRANT'); await verifyRecorded();
  await db.exec('GRANT EXECUTE ON FUNCTION public.fixture_unregistered() TO fixture_guest');
  await db.exec('CREATE TABLE public.fixture_unrelated (x int); GRANT SELECT ON public.fixture_unrelated TO fixture_guest');
  await verifyRecorded();
  await db.exec('GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO fixture_guest WITH GRANT OPTION');
  add(cancel,'GRANT'); await verifyRecorded();
  await db.exec('REVOKE GRANT OPTION FOR EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) FROM fixture_guest');
  add(cancel,'REVOKE'); await verifyRecorded();
  await db.exec('REVOKE EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb),public.cancel_transfer(uuid,text) FROM fixture_guest');
  const multi = (await events()).slice(expected.length);
  assert.equal(multi.length,2);
  assert.deepEqual([...multi].sort((a,b)=>a.signature.localeCompare(b.signature)), [
    {signature:approve,command:'REVOKE'},{signature:cancel,command:'REVOKE'}
  ]);
  expected.push(...multi);
  await verifyRecorded();
  await db.exec('REVOKE EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb),public.cancel_transfer(uuid,text) FROM fixture_guest');
  await verifyRecorded();
  assert.deepEqual(await protectedAcl(),aclBefore);
  console.log('PASS: exact signature, grant/revoke, grant-option changes, multi-target one audit per function, no-op and unrelated grant ignored');

  await db.exec('BEGIN; GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb) TO fixture_guest');
  assert.equal((await events()).length,expected.length+1);
  await db.exec('ROLLBACK');
  await verifyRecorded();
  assert.deepEqual(await protectedAcl(),aclBefore);
  await db.exec('BEGIN; SAVEPOINT fixture; GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO fixture_guest');
  assert.equal((await events()).length,expected.length+1);
  await db.exec('ROLLBACK TO SAVEPOINT fixture; COMMIT');
  await verifyRecorded();
  assert.deepEqual(await protectedAcl(),aclBefore);
  await db.exec("ALTER TABLE public.audit_events ADD CONSTRAINT fixture_audit_failure CHECK (action <> 'privileged_grant_change') NOT VALID");
  await assert.rejects(db.exec('GRANT EXECUTE ON FUNCTION public.cancel_transfer(uuid,text) TO fixture_guest'),/fixture_audit_failure/);
  await db.exec('ALTER TABLE public.audit_events DROP CONSTRAINT fixture_audit_failure');
  await verifyRecorded();
  assert.deepEqual(await protectedAcl(),aclBefore);
  console.log('PASS: transaction rollback, savepoint rollback and forced audit-write failure rolled back ACL and audit; no orphan snapshot');

  for (const role of ['anon','authenticated','service_role']) {
    await db.exec('SET ROLE '+role);
    await assert.rejects(db.exec('SELECT * FROM public.privileged_grant_statement_snapshot'),/permission denied/);
    await assert.rejects(db.exec('SELECT public.privileged_grant_acl_state()'),/permission denied/);
    await db.exec('RESET ROLE');
  }
  await assert.rejects(db.exec('GRANT EXECUTE ON FUNCTION public.privileged_grant_acl_state() TO authenticated'),/must remain owner-only/);
  await assert.rejects(db.exec('GRANT EXECUTE ON FUNCTION public.capture_privileged_grant_statement() TO fixture_guest'),/must remain owner-only/);
  await assert.rejects(db.exec('GRANT SELECT ON public.privileged_grant_statement_snapshot TO fixture_guest'),/must remain owner-only/);
  await verifyRecorded();
  console.log('PASS: future direct GRANT exposing any new audit internal rolls back');
  await db.exec('ALTER EVENT TRIGGER trg_capture_privileged_grants DISABLE');
  await assert.rejects(db.exec('GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb) TO fixture_guest'),/Missing privileged grant statement capture/);
  await db.exec('ALTER EVENT TRIGGER trg_capture_privileged_grants ENABLE');
  await verifyRecorded();
  assert.deepEqual(await protectedAcl(),aclBefore);
  await db.exec('ALTER EVENT TRIGGER trg_audit_privileged_grants DISABLE');
  await assert.rejects(db.exec('GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb) TO fixture_guest'),/Missing enabled privileged grant statement audit/);
  await db.exec('ALTER EVENT TRIGGER trg_audit_privileged_grants ENABLE');
  await verifyRecorded();
  await db.exec("INSERT INTO public.privileged_definer_functions(function_signature,reason) VALUES ('public.cancel_transfer(uuid,text)','duplicate alias fixture')");
  await assert.rejects(db.exec('GRANT EXECUTE ON FUNCTION public.fixture_unregistered() TO fixture_guest'),/Incomplete privileged grant audit registry/);
  await db.exec("DELETE FROM public.privileged_definer_functions WHERE function_signature='public.cancel_transfer(uuid,text)'");
  await verifyRecorded();
  assert.deepEqual(await protectedAcl(),aclBefore);
  console.log('PASS: clients cannot access internal state; missing BEFORE or AFTER and noncanonical duplicate registry alias fail closed');
  console.log('POSTGRES',JSON.stringify(await rows('SHOW server_version')));
  console.log('PASS: statement-scoped candidate; no external send or remote database');
  const rollback = readFileSync(new URL('./rollback-privileged-grant-event-audit-candidate.sql', import.meta.url),'utf8');
  const recordsBeforeRollback = await events();
  const alertsBeforeRollback = await alerts();
  await db.exec(rollback);
  assert.deepEqual(await protectedAcl(), aclBefore);
  assert.deepEqual(await rows("SELECT proacl::text,proowner FROM pg_proc WHERE oid='public.audit_privileged_grant_changes()'::regprocedure"), oldHandlerAcl);
  assert.deepEqual(await events(), recordsBeforeRollback);
  assert.deepEqual(await alerts(), alertsBeforeRollback);
  assert.equal((await rows("SELECT to_regclass('public.privileged_grant_statement_snapshot') IS NULL AS gone"))[0].gone,true);
  assert.equal((await rows("SELECT count(*) FROM pg_event_trigger WHERE evtname='trg_capture_privileged_grants'"))[0].count,0);
  console.log('PASS: isolated rollback removed only candidate internals; ACL and confirmed audit history preserved');

} finally {
  await db.close();
}
