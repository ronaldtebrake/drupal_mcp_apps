#!/usr/bin/env bash
# Run a read-only Codex CLI session against this computer's Umami host.
set -euo pipefail
umask 077
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)
port=${1:-8983}
[[ "$port" =~ ^[1-9][0-9]{3,4}$ ]] && (( port >= 1024 && port <= 65535 )) || { echo 'Choose a local port from 1024 through 65535.' >&2; exit 1; }
endpoint="http://127.0.0.1:$port"
curl --fail --silent --show-error --max-time 4 "$endpoint/" >/dev/null || {
  echo 'Start the Umami demo with bash judge.sh first.' >&2
  exit 1
}
dir=$(mktemp -d "${TMPDIR:-/tmp}/umami-request.XXXXXXXX")
trap 'rmdir "$dir" 2>/dev/null || true' EXIT
echo 'Dinner for four in 25 minutes. Which dish takes less prep?'
cd "$dir"
codex exec --ephemeral --ignore-user-config --skip-git-repo-check --sandbox read-only \
  -c "mcp_servers.umami.url=\"$endpoint/mcp\"" -c 'mcp_servers.umami.required=true' \
  -c 'mcp_servers.umami.enabled_tools=["openui_umami_catalog","openui_umami_open"]' \
  -c 'model_reasoning_effort="low"' --json - < "$here/prompt.txt" | node "$here/session.mjs" "$endpoint"
