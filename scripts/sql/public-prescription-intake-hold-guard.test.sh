#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/public-prescription-intake-hold-guard.sh"

id="$(printf '%064d' 1)"
mock_actual_id="$id"
mock_actual_label=prescription-fixture-1-1
mock_mode=none
mock_ports='{}'
mock_running=true
mock_fail_inspect=''
calls=0
allow_exec=false

docker() {
  case "$1" in
    exec|cp|rm)
      calls=$((calls + 1))
      if [[ "$allow_exec" == true && "$1" == exec ]]; then
        # Positive case proves exact isolated invocation; no actual Docker.
        local expected=(exec -i "$id" env -i PATH=/usr/local/bin:/usr/bin:/bin
          PGHOST=/var/run/postgresql PGPORT=5432 PGDATABASE=prescription_fixture
          PGUSER=postgres PGPASSWORD=synthetic-ci-only PGPASSFILE=/dev/null
          PGSSLMODE=disable stdbuf -oL -eL psql -X -v ON_ERROR_STOP=1
          -At -c 'SELECT current_database()')
        if [[ "$#" != "${#expected[@]}" ]]; then
          echo "FAIL incorrect argument count" >&2
          return 98
        fi
        local i=0 arg
        for arg in "$@"; do
          if [[ "$arg" != "${expected[$i]}" ]]; then
            echo "FAIL mismatched isolated socket invocation" >&2
            return 98
          fi
          i=$((i + 1))
        done
        return 0
      fi
      echo "ERROR: unsafe docker $1 attempted" >&2
      return 98 ;;
  esac
  case "$3" in
    *'.Id'*) key=id; val="$mock_actual_id" ;;
    *Config.Labels*) key=label; val="$mock_actual_label" ;;
    *NetworkMode*) key=network; val="$mock_mode" ;;
    *PortBindings*) key=ports; val="$mock_ports" ;;
    *State.Running*) key=state; val="$mock_running" ;;
    *) return 44 ;;
  esac
  if [[ "$mock_fail_inspect" == "$key" ]]; then return 44; fi
  printf '%s\n' "$val"
}

deny() {
  local result=0
  "$@" >/dev/null 2>&1 || result=$?
  if [[ "$result" != 97 ]]; then
    echo "FAIL unsafe prescription fixture guard returned $result (expected 97)" >&2
    exit 1
  fi
  if [[ "$calls" != 0 ]]; then
    echo "FAIL unsafe Docker execution/copy/removal occurred" >&2
    exit 1
  fi
}

export PRESCRIPTION_FIXTURE_EXPECTED_LABEL=prescription-fixture-1-1
unset PRESCRIPTION_FIXTURE_CONTAINER_ID
deny fixture_psql -At -c 'SELECT current_database()'
export PRESCRIPTION_FIXTURE_CONTAINER_ID=malformed
deny fixture_psql -At -c 'SELECT current_database()'
export PRESCRIPTION_FIXTURE_CONTAINER_ID="$id"
mock_actual_id="$(printf '%064d' 2)"
deny fixture_psql -At -c 'SELECT current_database()'
mock_actual_id="$id"
mock_mode=bridge
deny fixture_psql -At -c 'SELECT current_database()'
mock_mode=none
mock_ports='{"5432/tcp":[{"HostPort":"5432"}]}'
deny fixture_psql -At -c 'SELECT current_database()'
mock_ports='{}'
mock_actual_label=prescription-fixture-1-2
deny fixture_psql -At -c 'SELECT current_database()'
mock_actual_label=prescription-fixture-1-1
mock_running=false
deny fixture_psql -At -c 'SELECT current_database()'
mock_running=true
for inspection in id label network ports state; do
  mock_fail_inspect="$inspection"
  deny fixture_psql -At -c 'SELECT current_database()'
done
mock_fail_inspect=''
# Copy and cleanup operations must not bypass the same guard.
deny fixture_copy_sql /tmp unexpected.sql
mock_mode=bridge
deny fixture_copy_sql /tmp public-prescription-intake-hold-fixture.sql
deny fixture_final_process
deny fixture_cleanup
mock_mode=none

# Guard must also reject command-line overrides on an otherwise valid fixture.
deny fixture_psql -h remote.example -d real-db
deny fixture_psql -f /tmp/unexpected.sql
echo 'PASS 18 negative prescription fixture guard cases stopped before docker exec/cp/rm'
export PGHOST=remote.example PGDATABASE=real-db PGUSER=real-user PGPASSWORD=not-used
allow_exec=true
fixture_psql -At -c 'SELECT current_database()'
if [[ "$calls" != 1 ]]; then
  echo "FAIL valid isolated invocation not observed once" >&2
  exit 1
fi
echo 'PASS one positive private-socket invocation with inherited PG variables discarded'
