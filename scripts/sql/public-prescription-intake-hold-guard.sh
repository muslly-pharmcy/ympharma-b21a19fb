#!/usr/bin/env bash
# Never connect to a host PostgreSQL or inherited DSN. All database activity
# occurs inside exactly one disposable network-disabled Docker container.
# Explicit guards return nonzero even when called from an if/|| condition.
fixture_assert() {
  local id="${PRESCRIPTION_FIXTURE_CONTAINER_ID:-}"
  local label="${PRESCRIPTION_FIXTURE_EXPECTED_LABEL:-}"
  local actual_id actual_label mode ports running
  if ! [[ "$id" =~ ^[0-9a-f]{64}$ ]] || ! [[ "$label" =~ ^prescription-fixture-[0-9]+-[0-9]+$ ]]; then
    echo "Refusing prescription fixture: invalid disposable identity" >&2
    return 97
  fi
  if ! actual_id=$(docker inspect --format '{{.Id}}' "$id"); then
    echo "Refusing prescription fixture: container identity inspection failed" >&2
    return 97
  fi
  if ! actual_label=$(docker inspect --format '{{index .Config.Labels "io.ympharma.prescription-fixture"}}' "$id"); then
    echo "Refusing prescription fixture: container label inspection failed" >&2
    return 97
  fi
  if ! mode=$(docker inspect --format '{{.HostConfig.NetworkMode}}' "$id"); then
    echo "Refusing prescription fixture: network inspection failed" >&2
    return 97
  fi
  if ! ports=$(docker inspect --format '{{json .HostConfig.PortBindings}}' "$id"); then
    echo "Refusing prescription fixture: port inspection failed" >&2
    return 97
  fi
  if ! running=$(docker inspect --format '{{.State.Running}}' "$id"); then
    echo "Refusing prescription fixture: state inspection failed" >&2
    return 97
  fi
  if [[ "$actual_id" != "$id" || "$actual_label" != "$label" || "$mode" != none || "$running" != true ]] ||
     ! [[ "$ports" = null || "$ports" = '{}' ]]; then
    echo "Refusing prescription fixture: not the running network-disabled unexposed container" >&2
    return 97
  fi
}

fixture_psql() {
  fixture_assert || return 97
  # Prevent a future caller from overriding the private socket/database or
  # using an arbitrary fixture path through psql command-line switches.
  if ! { [[ "$#" -eq 3 && "$1" == -At && "$2" == -c ]] ||
         [[ "$#" -eq 2 && "$1" == -f && "$2" == /tmp/public-prescription-intake-hold-fixture.sql ]]; }; then
    echo "Refusing prescription fixture: unexpected psql arguments" >&2
    return 97
  fi
  docker exec -i "$PRESCRIPTION_FIXTURE_CONTAINER_ID" env -i PATH=/usr/local/bin:/usr/bin:/bin \
    PGHOST=/var/run/postgresql PGPORT=5432 PGDATABASE=prescription_fixture \
    PGUSER=postgres PGPASSWORD=synthetic-ci-only PGPASSFILE=/dev/null PGSSLMODE=disable \
    stdbuf -oL -eL psql -X -v ON_ERROR_STOP=1 "$@"
}

fixture_final_process() {
  fixture_assert || return 97
  docker exec "$PRESCRIPTION_FIXTURE_CONTAINER_ID" sh -c 'test "$(cat /proc/1/comm)" = postgres'
}

fixture_copy_sql() {
  local root="$1" file="$2"
  case "$file" in
    public-prescription-intake-hold-fixture.sql|public-prescription-intake-hold-review.sql|public-prescription-intake-hold-revert-review.sql) ;;
    *)
      echo "Refusing prescription fixture: unexpected SQL input" >&2
      return 97 ;;
  esac
  fixture_assert || return 97
  if [[ ! -f "$root/$file" || -L "$root/$file" ]]; then
    echo "Refusing prescription fixture: missing or linked SQL input" >&2
    return 97
  fi
  docker cp "$root/$file" "$PRESCRIPTION_FIXTURE_CONTAINER_ID:/tmp/$file"
}

fixture_cleanup() {
  # Do not clean up an unrelated or replaced container on guard failure.
  fixture_assert || return 97
  docker rm -f "$PRESCRIPTION_FIXTURE_CONTAINER_ID" >/dev/null 2>&1
}
