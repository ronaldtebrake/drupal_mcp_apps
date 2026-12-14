#!/usr/bin/env bash
# One command: provision a new key-free MCP site, then run both local servers.
set -euo pipefail
umask 077
usage() {
  printf 'Usage: bash examples/umami-site/judge.sh [--picker] NEW_DIRECTORY [DRUPAL_PORT] [HOST_PORT]\n'
  printf 'Defaults: Drupal 8920, MCP host 8921. Requires PHP, Composer, Node 22+, and npm.\n'
  printf 'Use --picker for the four interactive examples. First build the viewer in drupal_openui with npm run build:mcp.\n'
  printf 'Creates a new stock Umami site with authenticated MCP; no Drupal AI or API keys.\n'
}
fail() { printf '%s\n' "$*" >&2; exit 1; }
if [[ "${1:-}" == --help || "${1:-}" == -h ]]; then usage; exit 0; fi
picker=0
if [[ "${1:-}" == --picker ]]; then picker=1; shift; fi
[[ $# -ge 1 && $# -le 3 ]] || { usage >&2; exit 1; }
directory=$1
drupal_port=${2:-8920}
[[ "$drupal_port" =~ ^[0-9]{4,5}$ ]] || fail 'Use an integer Drupal port from 1024 through 65535.'
drupal_port=$((10#$drupal_port))
host_port=${3:-$((drupal_port + 1))}
[[ "$host_port" =~ ^[0-9]{4,5}$ ]] || fail 'Use an integer host port from 1024 through 65535.'
host_port=$((10#$host_port))
(( drupal_port >= 1024 && drupal_port <= 65535 && host_port >= 1024 && host_port <= 65535 && drupal_port != host_port )) || fail 'Use two different integer ports from 1024 through 65535.'
[[ ! -e "$directory" && ! -L "$directory" ]] || fail 'Refusing to change an existing directory or symlink. Choose a new site directory.'
for executable in node npm; do command -v "$executable" >/dev/null || fail "$executable is required."; done
node -e 'if (Number(process.versions.node.split(".")[0]) < 22) { console.error("Node 22 or later is required."); process.exit(1); }'
node --input-type=module - "$drupal_port" "$host_port" <<'JS'
import { createServer } from 'node:net';
for (const value of process.argv.slice(2)) await new Promise((resolve, reject) => {
  const server = createServer();
  server.once('error', (error) => reject(new Error(`Cannot bind local port ${value}: ${error.code}. No existing process was stopped.`)));
  server.listen(Number(value), '127.0.0.1', () => server.close(resolve));
});
JS
scripts=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
if (( picker )); then
  viewer="$scripts/../../../drupal_openui/modules/openui_mcp/dist"
  [[ -s "$viewer/viewer.html" && -s "$viewer/THIRD_PARTY_NOTICES.md" ]] || fail 'Build the MCP viewer first. Run (cd ../drupal_openui && npm ci && npm run build:mcp) from drupal_mcp_apps.'
fi
bash "$scripts/create.sh" "$directory" "$drupal_port" --mcp
site=$(cd -- "$directory" && pwd -P)
php "$scripts/prepare.php" host-port "$site" "$host_port"
if (( picker )); then exec bash "$site/judge.sh" --picker; fi
exec bash "$site/judge.sh"
