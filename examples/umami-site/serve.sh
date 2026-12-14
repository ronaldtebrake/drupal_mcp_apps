#!/usr/bin/env bash
set -euo pipefail
site=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ -f "$site/private/site.json" && -f "$site/web/.ht.router.php" ]] || { printf 'Run the copied serve.sh from the generated site.\n' >&2; exit 1; }
port=$(php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo (int)$v["port"];' "$site/private/site.json")
# Drupal resolves extension metadata relative to the document root during
# HTTP requests, including concurrent renderer requests in worker processes.
cd -- "$site/web"
printf 'Local Umami site: http://127.0.0.1:%s/recipes\n' "$port"
printf 'Use another terminal to run bash login.sh demo. Stop the server with Ctrl-C.\n'
# Parallel workers let preview and assets render while a provider stream is open.
# Absolute router paths remain valid when Drupal changes the working directory.
PHP_CLI_SERVER_WORKERS=4 exec php -d memory_limit=512M -d max_execution_time=180 -S "127.0.0.1:$port" -t "$site/web" "$site/web/.ht.router.php"
