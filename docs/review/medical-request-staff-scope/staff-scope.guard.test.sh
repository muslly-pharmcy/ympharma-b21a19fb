#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "${BASH_SOURCE[0]}")/staff-scope.guard.sh"
mode=none
actual_label=medical-scope-1-1
ports='{}'
running=true
fail_inspect=false
docker() {
  if [[ "$1" == exec ]]; then
    echo 'ERROR: unsafe database exec attempted' >&2
    return 98
  fi
  if [[ "$fail_inspect" == true ]]; then return 44; fi
  case "$3" in
    *Config.Labels*) printf '%s\n' "$actual_label";;
    *NetworkMode*) printf '%s\n' "$mode";;
    *PortBindings*) printf '%s\n' "$ports";;
    *State.Running*) printf '%s\n' "$running";;
    *) return 44;;
  esac
}
deny() {
  local result=0
  fixture_psql -c 'SELECT current_database()' >/dev/null 2>&1 || result=$?
  if [[ "$result" != 97 ]]; then
    echo "FAIL unsafe fixture guard returned $result (expected 97)" >&2
    exit 1
  fi
}
export MEDICAL_SCOPE_EXPECTED_LABEL=medical-scope-1-1
unset MEDICAL_SCOPE_CONTAINER_ID
deny
export MEDICAL_SCOPE_CONTAINER_ID="$(printf '%064d' 1)"
mode=bridge
deny
mode=none
ports='{"5432/tcp":[{"HostPort":"5432"}]}'
deny
ports='{}'
actual_label=medical-scope-1-2
deny
actual_label=medical-scope-1-1
running=false
deny
running=true
fail_inspect=true
deny
echo 'PASS six fixture guard failures stopped before docker exec'
