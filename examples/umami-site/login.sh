#!/usr/bin/env bash
set -euo pipefail
umask 077
site=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)
[[ -f "$site/private/site.json" ]] || { printf 'Run the copied login.sh from the generated site.\n' >&2; exit 1; }
case "${1:-demo}" in
  demo) user=umami_demo; destination=/recipes ;;
  admin) user=umami_admin; destination=/admin ;;
  *) printf 'Use login.sh demo or login.sh admin.\n' >&2; exit 1 ;;
esac
uri=$(php -r '$v=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR); echo $v["base_url"];' "$site/private/site.json")
cd -- "$site"
file="$site/private/$user-login-url.txt"
php -d memory_limit=512M vendor/drush/drush/drush.php --root="$site/web" --uri="$uri" user:login --no-browser --name="$user" "$destination" >"$file"
url=$(cat -- "$file")
# The browser carries the fragment through Drupal's local login redirect.
if [[ "$user" == umami_demo ]]; then url="$url#block-umami-openui-ask"; fi
if command -v open >/dev/null; then open "$url";
elif command -v xdg-open >/dev/null; then xdg-open "$url";
else printf 'Open the one-time login URL saved privately in %s\n' "$file";
fi
