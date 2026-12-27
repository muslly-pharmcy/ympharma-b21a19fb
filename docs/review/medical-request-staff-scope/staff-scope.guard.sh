#!/usr/bin/env bash
# Only execute psql through a disposable network-disabled Docker fixture.
# Explicit guards return nonzero even if invoked by a shell conditional,
# where Bash disables errexit within the function.
fixture_psql() {
  local id="${MEDICAL_SCOPE_CONTAINER_ID:-}"
  local label="${MEDICAL_SCOPE_EXPECTED_LABEL:-}"
  local actual_label mode ports running
  if ! [[ "$id" =~ ^[0-9a-f]{64}$ ]] || ! [[ "$label" =~ ^medical-scope-[0-9]+-[0-9]+$ ]]; then
    echo "Refusing database test: invalid disposable fixture identity" >&2
    return 97
  fi
  if ! actual_label=$(docker inspect --format '{{index .Config.Labels "io.ympharma.medical-scope-fixture"}}' "$id"); then
    echo "Refusing database test: fixture inspection failed" >&2
    return 97
  fi
  if ! mode=$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$id"); then
    return 97
  fi
  if ! ports=$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$id"); then
    return 97
  fi
  if ! running=$(docker inspect --format '{{.State.Running}}' "$id"); then
    return 97
  fi
  if [[ "$actual_label" != "$label" || "$mode" != none || "$running" != true ]] ||
     ! [[ "$ports" = null || "$ports" = '{}' ]]; then
    echo "Refusing database test: fixture is not a running network-disabled unexposed container" >&2
    return 97
  fi
  # No inherited PG* variables, password files, URL or credentials. psql only
  # sees the private socket inside this network-disabled container.
  docker exec -i "$id" env -i PATH=/usr/local/bin:/usr/bin:/bin \
    PGHOST=/var/run/postgresql PGPORT=5432 PGDATABASE=request_scope_fixture \
    PGUSER=postgres PGPASSWORD=synthetic-ci-only PGPASSFILE=/dev/null PGSSLMODE=disable \
    stdbuf -oL -eL psql -X -v ON_ERROR_STOP=1 "$@"
}
