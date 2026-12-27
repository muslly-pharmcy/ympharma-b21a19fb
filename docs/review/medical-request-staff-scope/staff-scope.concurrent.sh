#!/usr/bin/env bash
# Run only against disposable CI PostgreSQL after synthetic assertions.
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/staff-scope.guard.sh"
fixture_psql -c "UPDATE public.organizations SET status='active' WHERE id='10000000-0000-4000-8000-000000000001'" >/dev/null
log=$(mktemp)
trap 'rm -f "$log"' EXIT
fixture_psql >"$log" 2>&1 <<'SQL' &
BEGIN;
SET LOCAL ROLE service_role;
SELECT public.submit_bound_medical_request('30000000-0000-4000-8000-000000000003','10000000-0000-4000-8000-000000000001','synthetic','1234567','other',NULL);
\echo BOUND_LOCK_HELD
SELECT pg_sleep(6);
COMMIT;
SQL
writer=$!
for i in $(seq 1 50); do
  if grep -q BOUND_LOCK_HELD "$log"; then break; fi
  if ! kill -0 "$writer" 2>/dev/null; then cat "$log"; exit 1; fi
  sleep 0.1
done
grep -q BOUND_LOCK_HELD "$log"
# Rebinding source would change the target during intake if the trigger did
# not hold a transaction-level row-share lock on the verified binding.
if out=$(fixture_psql -c "SET lock_timeout='250ms'; UPDATE medical_request_security.source_binding SET organization_id='10000000-0000-4000-8000-000000000002'" 2>&1); then
  echo "FAIL concurrent source rebind unexpectedly succeeded"
  wait "$writer"
  exit 1
fi
grep -q 'lock timeout' <<<"$out"
# Organization activation state is similarly locked during the same transaction.
if out=$(fixture_psql -c "SET lock_timeout='250ms'; UPDATE public.organizations SET status='inactive' WHERE id='10000000-0000-4000-8000-000000000001'" 2>&1); then
  echo "FAIL concurrent organization deactivation unexpectedly succeeded"
  wait "$writer"
  exit 1
fi
grep -q 'lock timeout' <<<"$out"
wait "$writer"
if ! persisted_org="$(fixture_psql -At -c "SELECT organization_id::text FROM public.medical_requests WHERE id='30000000-0000-4000-8000-000000000003'")"; then
  echo "FAIL synthetic persisted organization unavailable"
  exit 1
fi
if [[ "$persisted_org" != 10000000-0000-4000-8000-000000000001 ]]; then
  echo "FAIL synthetic persisted organization mismatch"
  exit 1
fi
echo 'PASS source binding and organization status locked through insert transaction'
