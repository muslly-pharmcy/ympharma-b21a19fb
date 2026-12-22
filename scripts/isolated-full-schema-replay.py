"""Replay historical SQL only inside a fresh, disconnected local Supabase DB.

Never call hosted Supabase, use a database URL, or inject production data.
Migration outputs are intentionally suppressed; only path, SQLSTATE and line
number (if available) are reported because old migrations can embed credentials.
"""
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
DB_NAME = "supabase_db_omega_full_schema_qa"
SCRATCH = Path(os.environ["RUNNER_TEMP"]) / "omega-full-schema-qa"
if os.environ.get("GITHUB_ACTIONS") != "true":
    raise SystemExit("Refusing to execute outside disposable GitHub Actions runner")
if not (SCRATCH / "supabase/config.toml").is_file():
    raise SystemExit("Missing independently initialized scratch stack")

def run(args, **kwargs):
    return subprocess.run(args, check=True, text=True, capture_output=True, timeout=90, **kwargs).stdout.strip()

def inspect():
    data = json.loads(run(["docker", "inspect", DB_NAME]))
    if len(data) != 1 or data[0]["Name"] != "/" + DB_NAME:
        raise RuntimeError("Container identity mismatch")
    return data[0]

def assert_sandbox(state, disconnected=False):
    host = state["HostConfig"]
    if (host.get("Privileged") or host.get("NetworkMode") == "host"
            or host.get("PidMode") == "host"):
        raise RuntimeError("Unsafe container configuration")
    for mount in state.get("Mounts", []):
        if (mount.get("Type") == "bind" and mount.get("RW")) or "docker.sock" in mount.get("Destination", ""):
            raise RuntimeError("Writable host bind or Docker socket prohibited")
    if disconnected and state["NetworkSettings"]["Networks"]:
        raise RuntimeError("Container network still connected")

def sql_query(sql, *, stage="sql_query"):
    try:
        return run(["docker", "exec", "-u", "postgres", DB_NAME,
                    "psql", "-X", "-w", "-qAt", "-v", "ON_ERROR_STOP=1",
                    "-v", "VERBOSITY=verbose", "-U", "postgres", "-d", "postgres", "-c", sql])
    except subprocess.CalledProcessError as exc:
        codes = re.findall(r"(?:ERROR|FATAL):\s+([0-9A-Z]{5}):", exc.stderr or "")
        print(json.dumps({"status": "BLOCKED", "stage": stage, "database_role": "postgres",
                          "sqlstate": codes[-1] if codes else "unknown"}), flush=True)
        raise SystemExit(1) from None

state = inspect()
assert_sandbox(state)
for network in state["NetworkSettings"]["Networks"]:
    run(["docker", "network", "disconnect", network, DB_NAME])
assert_sandbox(inspect(), disconnected=True)
routes = run(["docker", "exec", DB_NAME, "cat", "/proc/net/route"])
if len(routes.splitlines()) != 1:
    raise SystemExit("Container retains IPv4 routes; refusing migration replay")
# No non-loopback interface, including IPv6.
interfaces = run(["docker", "exec", DB_NAME, "ls", "/sys/class/net"])
if interfaces.split() != ["lo"]:
    raise SystemExit("Container retains external network interfaces")
version = sql_query("SELECT current_setting('server_version_num')")
if not version.startswith("17"):
    raise SystemExit("PostgreSQL major version must match production 17")
# A custom GUC placeholder created by SET is not proof that pg_cron loaded.
cron_setting_sql = """SELECT setting FROM pg_settings
    WHERE name = 'cron.launch_active_jobs' AND vartype = 'bool' AND context = 'sighup'"""
cron_setting = sql_query(cron_setting_sql, stage="cron_precheck")
if cron_setting not in {"on", "off"}:
    raise SystemExit("pg_cron is not loaded with the expected setting; refusing migration replay")
if cron_setting == "on":
    # Bootstrap through the disposable container's OS owner. The local
    # socket does not necessarily allow logging in as supabase_admin.
    assert_sandbox(inspect(), disconnected=True)
    try:
        run(["docker", "exec", "-u", "postgres", DB_NAME, "sh", "-eu", "-c", """
            : "${PGDATA:?missing PostgreSQL data directory}"
            case "$PGDATA" in /*) ;; *) exit 2 ;; esac
            conf="$PGDATA/postgresql.auto.conf"
            test -f "$conf" && test ! -L "$conf" || exit 3
            test -f "$PGDATA/postmaster.pid" || exit 4
            command -v pg_ctl >/dev/null || exit 5
            printf '\\ncron.launch_active_jobs = off\\n' >> "$conf"
            pg_ctl -D "$PGDATA" reload
        """])
    except subprocess.CalledProcessError as exc:
        print(json.dumps({"status": "BLOCKED", "stage": "local_cron_configuration",
                          "exit_code": exc.returncode}), flush=True)
        raise SystemExit(1) from None
for _ in range(15):
    if sql_query(cron_setting_sql, stage="cron_verify") == "off":
        break
    time.sleep(1)
else:
    raise SystemExit("Cron cannot be disabled; refusing migration replay")
print(json.dumps({"sandbox": "PASS", "postgres_version_num": version, "external_interfaces": 0,
                  "cron_launch_active_jobs": False, "production_credentials": False}), flush=True)

files = sorted((ROOT / "supabase/migrations").glob("*.sql"))
if not files or any(not re.fullmatch(r"[0-9]{14}_[a-zA-Z0-9_-]+\.sql", p.name) for p in files):
    raise SystemExit("Unexpected migration inventory")
candidates = [ROOT / "scripts/sql" / name for name in (
    "ocr-tenant-transaction-candidate.sql", "ocr-tenant-lifecycle-candidate.sql",
    "sbdma-price-review-candidate.sql", "sbdma-price-preview-candidate.sql",
    "privileged-registry-repair-candidate.sql", "privileged-grant-event-audit-candidate.sql")]
for path in files + candidates:
    if not path.is_file() or path.is_symlink():
        raise SystemExit("Unexpected migration file")
    # SQL-only replay; reject psql shell/meta commands rather than trusting them.
    if re.search(r"(?m)^\s*\\", path.read_text(encoding="utf-8-sig")):
        raise SystemExit("Unreviewed psql metacommand: " + path.name)

def apply(path):
    assert_sandbox(inspect(), disconnected=True)
    with path.open("rb") as source:
        result = subprocess.run(["docker", "exec", "-i", "-u", "postgres", DB_NAME,
                                 "psql", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose",
                                 "-U", "postgres", "-d", "postgres", "-f", "-"],
                                stdin=source, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=90)
    if result.returncode:
        err = result.stderr.decode("utf-8", errors="replace")
        codes = re.findall(r"(?:ERROR|FATAL):\s+([0-9A-Z]{5}):", err)
        lines = re.findall(r"psql:<stdin>:(\d+):", err)
        print(json.dumps({"status":"BLOCKED", "file":path.name, "sqlstate":codes[-1] if codes else "unknown",
                          "line":lines[-1] if lines else "unknown", "exit_code":result.returncode}), flush=True)
        raise SystemExit(1)
    print("PASS " + path.name, flush=True)

for path in files:
    apply(path)
print(json.dumps({"historical_migrations_applied": len(files)}), flush=True)
for path in candidates:
    apply(path)
result = sql_query("""SELECT
  EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='public'
    AND table_name='catalog_import_jobs' AND column_name='organization_id')
  AND NOT has_function_privilege('authenticated',
    'public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text)','EXECUTE')
  AND NOT has_function_privilege('authenticated',
    'public.commit_sbdma_prices_candidate(uuid,uuid,uuid)','EXECUTE')
  AND NOT has_function_privilege('authenticated',
    'public.preview_sbdma_price_review_candidate(uuid,uuid,uuid)','EXECUTE')
  AND NOT has_table_privilege('authenticated','public.sbdma_price_review_candidate','SELECT')
  AND has_function_privilege('service_role',
    'public.create_ocr_purchase_draft_candidate(uuid,uuid,uuid,uuid,uuid,text,text)','EXECUTE')
  AND has_function_privilege('service_role',
    'public.preview_sbdma_price_review_candidate(uuid,uuid,uuid)','EXECUTE')""")
if result != "t":
    raise SystemExit("Candidate schema/ACL contract failed")
security_result = sql_query("""SELECT
  (SELECT relrowsecurity FROM pg_class WHERE oid = 'public.organizations'::regclass)
  AND (SELECT count(*) = 1 FROM pg_policy
       WHERE polrelid = 'public.organizations'::regclass AND polpermissive AND polcmd IN ('a', '*'))
  AND EXISTS (
    SELECT 1 FROM pg_policy
    WHERE polrelid = 'public.organizations'::regclass
      AND polname = 'orgs_insert_authenticated' AND polpermissive AND polcmd = 'a'
      AND polroles = ARRAY['authenticated'::regrole::oid]
      AND regexp_replace(replace(pg_get_expr(polwithcheck, polrelid), 'public.', ''),
                       '[[:space:]()]', '', 'g')
          = 'created_by=SELECTauth.uidASuidANDis_owner_or_adminSELECTauth.uidASuid'
  )
  AND EXISTS (
    SELECT 1 FROM pg_attrdef d JOIN pg_attribute a ON a.attrelid = d.adrelid AND a.attnum = d.adnum
    WHERE d.adrelid = 'public.organizations'::regclass AND a.attname = 'created_by'
      AND pg_get_expr(d.adbin, d.adrelid) = 'auth.uid()'
  )
  AND NOT has_function_privilege('anon', 'public.ack_staff_alert(uuid)', 'EXECUTE')
  AND NOT has_function_privilege('authenticated', 'public.ack_staff_alert(uuid)', 'EXECUTE')
  AND has_function_privilege('service_role', 'public.ack_staff_alert(uuid)', 'EXECUTE')""")
if security_result != "t":
    raise SystemExit("Organization creation / internal alert access contract failed")
# Each condition mirrors the existing security-grants regression tests. Unlike
# the ordinary Vitest run, this path must have the real migrated, isolated DB.
registry_checks = sql_query("""WITH
  grants AS (
    SELECT r.function_signature, g.anon_can_execute, g.authenticated_can_execute,
           g.is_security_definer, g.search_path_locked
    FROM public.privileged_definer_functions r
    LEFT JOIN public.v_privileged_definer_grants g USING (function_signature)
  ), helpers AS (
    SELECT * FROM public.v_privileged_definer_grants
    WHERE function_signature IN ('public.hc_doctors_protect_self_update()',
                                 'public.profiles_protect_self_update()')
  ), defs AS (
    SELECT pg_get_functiondef('public.hc_doctors_protect_self_update()'::regprocedure) hc,
           pg_get_functiondef('public.profiles_protect_self_update()'::regprocedure) pr
  )
SELECT json_build_object(
  'registry_nonempty', EXISTS(SELECT 1 FROM grants),
  'registry_complete', NOT EXISTS(SELECT 1 FROM grants WHERE is_security_definer IS DISTINCT FROM true),
  'no_anon_execute', NOT EXISTS(SELECT 1 FROM grants WHERE anon_can_execute IS DISTINCT FROM false),
  'helpers_no_external_execute', (SELECT count(*)=2 FROM helpers)
    AND NOT EXISTS(SELECT 1 FROM helpers WHERE anon_can_execute OR authenticated_can_execute),
  'search_path_locked', NOT EXISTS(SELECT 1 FROM grants WHERE search_path_locked IS DISTINCT FROM true),
  'doctor_trigger', EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.hc_doctors'::regclass
      AND tgname='trg_hc_doctors_protect_self_update' AND NOT tgisinternal),
  'profile_trigger', EXISTS(SELECT 1 FROM pg_trigger WHERE tgrelid='public.profiles'::regclass
      AND tgname='trg_profiles_protect_self_update' AND NOT tgisinternal),
  'audit_source_contract', (SELECT strpos(hc,'action, resource_type, resource_id, payload') > 0
      AND strpos(hc,'self_update_reverted') > 0
      AND strpos(pr,'self_update_reverted') > 0 AND strpos(pr,'staff_alerts') > 0 FROM defs),
  'grant_event_trigger_enabled', EXISTS(SELECT 1 FROM pg_event_trigger
      WHERE evtname='trg_audit_privileged_grants' AND evtenabled::text IN ('O','A','R'))
)""", stage="privileged_registry_contract")
registry_result = json.loads(registry_checks)
print(json.dumps({"isolated_db_security_checks": registry_result}), flush=True)
if len(registry_result) != 9 or not all(value is True for value in registry_result.values()):
    raise SystemExit("Full-schema privileged registry security contract failed")

# Exercise the audit handler only inside the disconnected disposable database.
# Every ACL and audit row from this smoke test is rolled back. Assertions fail
# if actual migrated audit/alert constraints prevent recording the operations.
acl_smoke = sql_query("""BEGIN;
DO $fixture$
DECLARE prior_events bigint; prior_alerts bigint;
BEGIN
  IF has_function_privilege('anon','public.approve_classification(uuid,jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'Fixture requires an initially protected function';
  END IF;
  SELECT count(*) INTO prior_events FROM public.audit_events
    WHERE action='privileged_grant_change'
      AND payload->>'signature'='public.approve_classification(uuid, jsonb)';
  SELECT count(*) INTO prior_alerts FROM public.staff_alerts
    WHERE kind='privileged_grant_change'
      AND entity_id='public.approve_classification(uuid, jsonb)'
      AND channels=ARRAY['dashboard']::text[] AND whatsapp_status='skipped';
  GRANT EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb) TO anon;
  REVOKE EXECUTE ON FUNCTION public.approve_classification(uuid,jsonb) FROM anon;
  IF has_function_privilege('anon','public.approve_classification(uuid,jsonb)','EXECUTE')
     OR (SELECT count(*) FROM public.audit_events WHERE action='privileged_grant_change'
       AND payload->>'signature'='public.approve_classification(uuid, jsonb)') <> prior_events + 2
     OR (SELECT count(*) FROM public.staff_alerts WHERE kind='privileged_grant_change'
       AND entity_id='public.approve_classification(uuid, jsonb)'
       AND channels=ARRAY['dashboard']::text[] AND whatsapp_status='skipped') <> prior_alerts + 2
     OR EXISTS(SELECT 1 FROM public.privileged_grant_statement_snapshot) THEN
    RAISE EXCEPTION 'Grant audit fixture invariant failed';
  END IF;
END;
$fixture$;
SELECT 'PASS: two audit events and dashboard alerts; ACL restored';
ROLLBACK;""", stage="privileged_grant_event_smoke")
if acl_smoke != "PASS: two audit events and dashboard alerts; ACL restored":
    raise SystemExit("Grant audit smoke result missing")
print(acl_smoke, flush=True)
print(json.dumps({"status":"PASS","historical_migrations":len(files),"candidate_files":len(candidates),
                  "scope":"full repository migration replay plus schema/ACL contract only",
                  "production_writes":0,"functional_http_e2e":False}), flush=True)
