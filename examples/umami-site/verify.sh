#!/usr/bin/env bash
set -euo pipefail
site=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ -f "$site/private/site.json" ]] || { printf 'Run the copied verify.sh from the generated site.\n' >&2; exit 1; }
uri=$(php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo $v["base_url"];' "$site/private/site.json")
cd -- "$site"
exec php -d memory_limit=512M vendor/drush/drush/drush.php --root="$site/web" --uri="$uri" php:script tools/umami-site/verify.php
