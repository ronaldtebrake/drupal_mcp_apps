#!/usr/bin/env bash
# From the drupal_mcp_apps checkout, alongside drupal_openui for the Node host
# Run with bash examples/umami-codex/install.sh ../openui-demo-site
# Use a fresh directory outside both repositories. No API key is needed.
set -euo pipefail
umask 077
export COMPOSER_NO_INTERACTION=1
apps=$(pwd -P)
tools="$apps/examples/umami-site"
target=${1:?Supply a new demo directory}
port=${2:-8982}
host=${3:-8983}
test -f "$tools/prepare.php" && test -f ../drupal_openui/package.json || { echo "Run from drupal_mcp_apps with drupal_openui alongside it."; exit 1; }
[[ ! -e "$target" && ! -L "$target" ]] || { echo "Choose a new directory."; exit 1; }
[[ "$port" =~ ^[1-9][0-9]{3,4}$ && "$host" =~ ^[1-9][0-9]{3,4}$ ]]
(( port >= 1024 && port <= 65535 && host >= 1024 && host <= 65535 && port != host ))
target="$(cd "$(dirname "$target")" && pwd -P)/$(basename "$target")"
php "$tools/prepare.php" preflight "$apps" "$target"

# Drupal gets OpenUI from Drupal Git through Composer, independent of the Node checkout.
composer create-project --no-progress drupal/recommended-project:11.4.15 "$target"
cd "$target"
composer config repositories.openui vcs https://git.drupalcode.org/project/openui.git
composer require 'drupal/openui:1.0.x-dev' 'drush/drush:^13.7' --no-progress
php web/modules/contrib/openui/patches/configure.php .
composer update drupal/mcp_server drupal/tool drupal/mcp_server_tool_bridge mcp/sdk cweagans/composer-patches --with-all-dependencies --no-progress
composer show drupal/openui

# Only the two demo adapters come from drupal_mcp_apps.
mkdir -p web/modules/custom tools/umami-site private
tar -C "$apps/modules" --exclude=tests -cf - openui_umami openui_umami_mcp | tar -C web/modules/custom -xf -
for module in openui_umami openui_umami_mcp; do
  cp "$apps"/{LICENSE.txt,THIRD_PARTY_NOTICES.md} "web/modules/custom/$module/"
done
cp "$tools"/{setup.php,verify.php,verify-mcp.php} tools/umami-site/
cp "$tools"/{login.sh,serve.sh,verify.sh} .
cp "$tools/judge-run.sh" judge.sh
printf '\n/private/\n' >> .gitignore
php -r 'echo json_encode(["base_url"=>"http://127.0.0.1:".$argv[1],"port"=>(int)$argv[1],"host_port"=>(int)$argv[2],"source"=>$argv[3],"mcp"=>true], JSON_THROW_ON_ERROR);' "$port" "$host" "$apps" >private/site.json
php "$tools/prepare.php" credentials "$target"
drush=(php -d memory_limit=512M vendor/drush/drush/drush.php --root="$target/web" --uri="http://127.0.0.1:$port")
"${drush[@]}" --config="$target/private/install" site:install demo_umami --db-url="sqlite://localhost/$target/private/site.sqlite?module=sqlite" --account-name=umami_admin -y >private/install.log 2>&1
php "$tools/prepare.php" settings "$target"
"${drush[@]}" en openui_umami navigation basic_auth serialization -y
"${drush[@]}" en openui_umami_mcp -y
OPENUI_DEMO_ROOT="$target" "${drush[@]}" php:script tools/umami-site/setup.php
"${drush[@]}" cr
bash verify.sh
echo "Run bash judge.sh in the demo directory to start Drupal and the MCP host."
