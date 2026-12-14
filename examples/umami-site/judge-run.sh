#!/usr/bin/env bash
# Copied as SITE/judge.sh: restart only this generated site's two processes.
set -euo pipefail
umask 077
site=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ -f "$site/private/site.json" && -f "$site/private/demo-credentials.json" ]] || { printf 'Run judge.sh from a generated MCP site.\n' >&2; exit 1; }
source_dir=$(php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); if(empty($v["mcp"]))exit(1); echo $v["source"];' "$site/private/site.json")
drupal_port=$(php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo (int)$v["port"];' "$site/private/site.json")
picker=0
if [[ "${1:-}" == --picker ]]; then picker=1; shift; fi
host_port=${1:-$(php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo (int)($v["host_port"]??($v["port"]+1));' "$site/private/site.json")}
[[ "$host_port" =~ ^[0-9]{4,5}$ ]] && (( 10#$host_port >= 1024 && 10#$host_port <= 65535 && 10#$host_port != drupal_port )) || { printf 'Choose a different host port from 1024 through 65535.\n' >&2; exit 1; }
host_port=$((10#$host_port))
if (( picker )); then
  host=(node "$source_dir/examples/umami-codex/browser/server.mjs" "$site" "$host_port")
  start_path=/picker
else
  host=(node "$source_dir/examples/mcp-umami-host/server.mjs" --fixture "$site/private/demo-credentials.json")
  start_path=/
fi
[[ -f "${host[1]}" ]] || { printf 'The original drupal_mcp_apps checkout is needed to run the local MCP host.\n' >&2; exit 1; }
cd -- "$source_dir"
# Only install when direct dependencies are missing or differ from the lock.
if ! node --input-type=module - <<'JS'
import { readFileSync } from 'node:fs';
try {
  const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const lock = JSON.parse(readFileSync('package-lock.json', 'utf8'));
  for (const name of Object.keys({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const installed = JSON.parse(readFileSync(`node_modules/${name}/package.json`, 'utf8'));
    if (installed.version !== lock.packages[`node_modules/${name}`]?.version) process.exit(1);
  }
} catch { process.exit(1); }
JS
then DO_NOT_TRACK=1 npm ci --no-audit --no-fund; fi
node --input-type=module - "$drupal_port" "$host_port" <<'JS'
import { createServer } from 'node:net';
for (const value of process.argv.slice(2)) await new Promise((resolve, reject) => {
  const server = createServer();
  server.once('error', (error) => reject(new Error(`Cannot bind local port ${value}: ${error.code}. No existing process was stopped.`)));
  server.listen(Number(value), '127.0.0.1', () => server.close(resolve));
});
JS
# Job control gives each owned server its own process group, including PHP's
# worker children. Cleanup never targets a port, process name, or existing site.
set -m
drupal_pid=''
host_pid=''
cleanup() {
  trap - EXIT INT TERM
  for pid in "$host_pid" "$drupal_pid"; do
    if [[ -n "$pid" ]]; then kill -TERM -- "-$pid" 2>/dev/null || true; fi
  done
  for pid in "$host_pid" "$drupal_pid"; do
    if [[ -n "$pid" ]]; then wait "$pid" 2>/dev/null || true; fi
  done
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
bash "$site/serve.sh" >"$site/private/drupal-server.log" 2>&1 &
drupal_pid=$!
PORT="$host_port" "${host[@]}" >"$site/private/mcp-host.log" 2>&1 &
host_pid=$!
node --input-type=module - "$drupal_port" "$host_port" <<'JS'
const urls = [`http://127.0.0.1:${process.argv[2]}/recipes`, `http://127.0.0.1:${process.argv[3]}/`];
for (const url of urls) {
  let ready = false;
  for (let attempt = 0; attempt < 60 && !ready; attempt++) {
    try { ready = (await fetch(url, { signal: AbortSignal.timeout(1000) })).ok; } catch {}
    if (!ready) await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error('A local server did not start. Inspect the generated site private/*.log files.');
}
JS
php "$site/tools/umami-site/verify-mcp.php" "$site"
printf '\nJudge site ready. No AI provider or keys are required.\n'
printf 'MCP host: http://127.0.0.1:%s%s\n' "$host_port" "$start_path"
printf 'Drupal recipes: http://127.0.0.1:%s/recipes\n' "$drupal_port"
printf 'Sign into Drupal: cd %q && bash login.sh demo\n' "$site"
printf 'Stop both servers with Ctrl+C. Restart: bash %q' "$site/judge.sh"
if (( picker )); then printf ' --picker'; fi
printf '\n'
printf 'Server logs: %s/private/drupal-server.log and mcp-host.log\n' "$site"
# Exit and clean up both groups if either server stops unexpectedly.
while kill -0 "$drupal_pid" 2>/dev/null && kill -0 "$host_pid" 2>/dev/null; do sleep 1; done
printf 'A judge server stopped; shutting down its companion. Inspect private/*.log.\n' >&2
exit 1
