#!/usr/bin/env bash
# Provision a new, disposable Drupal Umami demo without an AI provider.
set -euo pipefail
umask 077
unset CDPATH

usage() {
  cat <<'HELP'
Usage: bash examples/umami-site/create.sh NEW_DIRECTORY [PORT] [--mcp] [--studio]

Installs Drupal 11.4.15's stock Umami demo profile and recipe content, plus
the HTTP OpenUI module and a limited demo account. --mcp also installs the
reviewed MCP dependency commits and patches and enables the Umami MCP App.
PORT defaults to 8920. Keep drupal_openui beside drupal_mcp_apps and choose
a new site outside both checkouts. Its parent directory must already exist.

--studio installs Canvas, Views, collection drafts and recipe view modes.
The local demo account can open reviewed answers in the Canvas editor.

Requires PHP 8.3+, Composer 2, SQLite support, and internet access. Uses the
committed browser bundles. No model provider, key, MCP patch, or test provider
is installed by default. Drupal AI is optional and is never installed here.
Credentials and installation logs stay outside the web root.
HELP
}
fail() { printf '%s\n' "$*" >&2; exit 1; }
mcp=0
studio=0
positional=()
for argument in "$@"; do
  case "$argument" in
    --help|-h) usage; exit 0 ;;
    --mcp) mcp=1 ;;
    --studio) studio=1 ;;
    --*) fail 'Unknown option. Use --mcp or --help.' ;;
    *) positional+=("$argument") ;;
  esac
done
[[ ${#positional[@]} -ge 1 && ${#positional[@]} -le 2 ]] || { usage >&2; exit 1; }
requested=${positional[0]}
case "$requested" in *$'\n'*|*$'\r'*) fail 'Choose a site path without line breaks.' ;; esac
port=${positional[1]:-8920}
[[ "$port" =~ ^[0-9]{4,5}$ ]] || fail 'Use an integer port from 1024 through 65535.'
(( 10#$port >= 1024 && 10#$port <= 65535 )) || fail 'Use an integer port from 1024 through 65535.'
port=$((10#$port))
[[ -d "$(dirname -- "$requested")" ]] || fail 'The parent directory must already exist.'
parent=$(cd -- "$(dirname -- "$requested")" && pwd -P)
target="$parent/$(basename -- "$requested")"
[[ ! -e "$target" && ! -L "$target" ]] || fail 'Refusing to change an existing directory or symlink. Choose a new site directory.'
case "$target" in *'?'*|*'#'*|*$'\n'*|*$'\r'*) fail 'Choose a site path without question marks, fragments, or line breaks.' ;; esac
source_dir=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../.." && pwd -P)
command -v php >/dev/null || fail 'php is required.'
php "$source_dir/examples/umami-site/prepare.php" preflight "$source_dir" "$target"
command -v composer >/dev/null || fail 'composer is required.'
composer --version --no-ansi

printf 'Creating a new disposable site at %s\n' "$target"
composer create-project --no-interaction --prefer-dist --no-install 'drupal/recommended-project:11.4.15' "$target"
cd -- "$target"
mkdir -m 700 private
trap 'printf "Setup did not finish. The new directory is preserved at %s; existing sites were not changed.\n" "$target" >&2' ERR
php "$source_dir/examples/umami-site/prepare.php" project "$source_dir" "$target" "$port" "$mcp" "$studio"
if (( mcp )); then
  # The renderer owns the server requirements, patch checksums and plugin setup.
  php packages/openui/patches/configure.php "$target"
fi
# The upstream template includes its own lock; resolve our added dependencies
# once, then retain the generated lock for subsequent composer install runs.
composer update --with-all-dependencies --no-interaction --prefer-dist
php "$source_dir/examples/umami-site/prepare.php" credentials "$target"
# Composer exposes Drush through a shell launcher. Invoke the PHP entry point
# directly so the per-process memory setting reaches Drush itself.
drush=(php -d memory_limit=512M "$target/vendor/drush/drush/drush.php")

printf 'Installing Drupal. The installation log is private/install.log.\n'
# The new database path is explicit so a user's global Drush configuration
# cannot redirect this installer to another database. Password stays private.
"${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" --config="$target/private/install" site:install demo_umami --db-url="sqlite://localhost/$target/private/site.sqlite?module=sqlite" --account-name=umami_admin -y >private/install.log 2>&1
php "$source_dir/examples/umami-site/prepare.php" settings "$target"
"${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" en openui_umami navigation basic_auth serialization -y
if (( mcp )); then
  "${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" en openui_umami_mcp -y
fi
OPENUI_DEMO_ROOT="$target" "${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" php:script tools/umami-site/setup.php
if (( studio )); then
  "${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" en openui_views openui_drafts openui_recipe_modes openui_canvas openui_elements -y
  "${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" php:script "$source_dir/examples/umami-site/studio.php"
fi
"${drush[@]}" --root="$target/web" --uri="http://127.0.0.1:$port" cr
bash verify.sh
trap - ERR

printf '\nSite ready. Drupal AI and model keys are not required or installed.\n'
printf 'Start the local server: cd %q && bash serve.sh\n' "$target"
printf 'Then open a signed-in demo: cd %q && bash login.sh demo\n' "$target"
if (( mcp )); then printf 'Authenticated MCP endpoint: http://127.0.0.1:%s/mcp\n' "$port"; fi
printf 'Private demo credentials: %s/private/demo-credentials.json\n' "$target"
printf 'The generated composer.lock records the installed dependency versions.\n'
