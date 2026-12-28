#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
[[ "${CATALOG_STAGE_D_HTTP:-}" == isolated-docker && "${GITHUB_ACTIONS:-}" == true ]] || { echo "fixture CI only"; exit 2; }
[[ "${GITHUB_REPOSITORY:-}" == muslly-pharmcy/ympharma-b21a19fb
   && "${GITHUB_EVENT_NAME:-}" == pull_request
   && "${GITHUB_BASE_REF:-}" == qa/agent-activation-hold-20261227
   && "${GITHUB_HEAD_REF:-}" == qa/agent-controls-regression-20261227
   && "${CATALOG_STAGE_D_PR_HEAD:-}" =~ ^[0-9a-f]{40}$ ]] || exit 2
[[ "$(git rev-parse HEAD)" == "$CATALOG_STAGE_D_PR_HEAD" ]] || exit 2
test "$(git hash-object ../fixture.sql)" = 4f7e56b8778c7c127dd169b1e181f03c13a30d1d
test "$(git hash-object ../anon-column-revoke-rehearsal.sql)" = bd56b128ba12c74e88ad9d03a8d7599eded4fc55
test "$(git hash-object ../stage-b/fixture-extension.sql)" = 47d92e934d0b3ec30dd6481f13da9521afa500ee
test "$(git hash-object ../stage-b/staff-raw-invoker.review.sql)" = aa78f95ed43a0d8722bc0a50fe1031a228314170
test "$(git hash-object ../stage-c/http-fixture-extension.sql)" = bdf759efc8a2a31d137d6b7c272f50c986236a35
test "$(git hash-object ../stage-c/candidate-acl.fixture.sql)" = 4166886af8f79fa90b8ef444552661a5a088c0d7
view="../../../../supabase/migrations/20260804184859_8e025fe8-57a7-4d1f-8137-8de8daef60ac.sql"
test "$(git hash-object "$view")" = ee7388fe3b23fb94d044d2035b3a4f2bad62f57e
cfg=$(mktemp -d)
d(){ env -i PATH=/usr/bin:/bin:/usr/local/bin LANG=C.UTF-8 docker --config "$cfg" --host unix:///var/run/docker.sock "$@"; }
tag="stage-d-http-${GITHUB_RUN_ID:-0}-${GITHUB_RUN_ATTEMPT:-0}"
db="$tag-db"; api="$tag-api"; net="$tag-net"
cleanup(){ d rm -f "$api" "$db" >/dev/null 2>&1 || true; d network rm "$net" >/dev/null 2>&1 || true; rmdir "$cfg" || true; }
trap cleanup EXIT
# Pull images before private network; record digests for audit.
for image in postgres:17.6 postgrest/postgrest:v16.8 python:3.12-slim; do
 d pull "$image"
 d image inspect --format '{{json .RepoDigests}}' "$image"
done
pg_image="$(d image inspect --format '{{.Id}}' postgres:17.6)"
api_image="$(d image inspect --format '{{.Id}}' postgrest/postgrest:v16.8)"
client_image="$(d image inspect --format '{{.Id}}' python:3.12-slim)"
for id in "$pg_image" "$api_image" "$client_image"; do
 [[ "$id" =~ ^sha256:[0-9a-f]{64}$ ]] || exit 2
done
d network create --internal "$net"
[[ "$(d network inspect --format '{{.Internal}}' "$net")" == true ]]
no_published_ports() {
 [[ "$(d inspect --format '{{len .HostConfig.PortBindings}}' "$1")" == 0 ]] &&
 [[ "$(d inspect --format '{{.HostConfig.NetworkMode}}' "$1")" == "$net" ]]
}
d run -d --pull never --network "$net" --network-alias db --name "$db" -e POSTGRES_DB=catalog_acl_lab_http -e POSTGRES_PASSWORD=stage-c-disposable-db "$pg_image"
no_published_ports "$db"
db_ready=0
for i in {1..45}; do
 if d exec "$db" pg_isready -h 127.0.0.1 -U postgres -d catalog_acl_lab_http; then db_ready=1; break; fi
 sleep 1
done
[[ "$db_ready" == 1 ]] || { echo 'fixture PostgreSQL readiness failed'; exit 1; }
# All setup SQL through fresh container Unix socket. No user/host connection string used.
psql(){ d exec -i "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d catalog_acl_lab_http; }
{ cat ../fixture.sql ../stage-b/fixture-extension.sql; echo "SET catalog_acl.fixture_id='isolated-synthetic-catalog-acl-stage-c-v1';"; cat ../stage-c/http-fixture-extension.sql store-fixture-extension.sql; } | psql
# Reuse Stage C candidate ACL before starting HTTP, plus exact source view.
{ printf "SET catalog_acl.fixture_id='isolated-synthetic-catalog-acl-stage-c-v1';\n";
  cat ../stage-c/candidate-acl.fixture.sql "$view";
} | psql
d run -d --pull never --network "$net" --network-alias api --name "$api" \
 -e PGRST_DB_URI=postgres://authenticator:stage-c-fixture-authenticator-only@db:5432/catalog_acl_lab_http \
 -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_DB_PRE_REQUEST=public.stage_c_request_guard \
 -e PGRST_JWT_SECRET=stage-c-fixture-only-secret-never-use-outside-disposable-ci \
 -e PGRST_JWT_AUD=catalog-acl-fixture "$api_image"
no_published_ports "$api"
# No ports published, no proxy/env/secrets forwarded. Read-only client mount.
http(){ d run --rm --pull never --network "$net" -v "$(pwd)/store-http-proof.py:/proof.py:ro" "$client_image" python /proof.py "$1"; }
wait_http(){
 for i in {1..30}; do
  if http "$1"; then return 0; fi
  sleep 1
 done
 echo "fixture HTTP $1 readiness failed"
 return 1
}
wait_http ready
http baseline
{ printf "SET catalog_acl.fixture_id='isolated-synthetic-catalog-acl-stage-c-v1';\n"; cat narrow-allowlist.fixture.sql; echo "NOTIFY pgrst,'reload schema';"; } | psql
wait_http reloaded
http candidate
