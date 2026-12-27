#!/usr/bin/env bash
# Execute CI test commands as the original unprivileged runner with only loopback.
# Dependencies and browsers must already be installed. Never fall back to host network.
set -euo pipefail
if [ "$#" -eq 0 ]; then echo "missing offline test command" >&2; exit 64; fi
if [ "$(id -u)" -eq 0 ]; then echo "refusing root test runner" >&2; exit 64; fi
runner_uid="$(id -u)"
runner_gid="$(id -g)"
runner_home="$HOME"
runner_path="$PATH"
runner_workdir="$PWD"
sudo -- unshare --net -- /bin/bash -euc '
  uid=$1; gid=$2; home=$3; path=$4; workdir=$5; shift 5
  ip link set dev lo up
  [ "$(ip -o link show | wc -l)" -eq 1 ]
  [ -z "$(ip route show default)" ]
  [ -z "$(ip -6 route show default)" ]
  # No inherited service credentials; only deterministic test environment.
  cd "$workdir"
  printf "OFFLINE_CI_NAMESPACE: loopback only; executing as uid=%s\n" "$uid"
  exec setpriv --reuid "$uid" --regid "$gid" --clear-groups --no-new-privs \
    /usr/bin/env -i PATH="$path" HOME="$home" PWD="$workdir" CI=true GITHUB_ACTIONS=true LANG=C.UTF-8 \
    /bin/bash -euc '\''
      for sock in /var/run/docker.sock /run/docker.sock; do
        if [ -S "$sock" ] && [ -w "$sock" ]; then echo "offline runner can access host Docker socket" >&2; exit 1; fi
      done
      exec "$@"
    '\'' offline-unprivileged "$@"
' offline-ci "$runner_uid" "$runner_gid" "$runner_home" "$runner_path" "$runner_workdir" "$@"
