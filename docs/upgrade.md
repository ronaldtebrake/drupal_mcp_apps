# Updating an older Drupal MCP Apps site

The [Umami installer](../examples/umami-site/README.md) creates a new site.
Use these notes only when maintaining an existing installation.

## Before replacing the old code

Back up the site and review enabled modules. While the previous checkout
is still present, uninstall any enabled extensions from this list, starting
with dependants. Review Drupal’s uninstall confirmation and preserve any
content you need. Skip extensions your site never enabled.

- `mcp_apps_commerce_dev` and `mcp_apps_commerce_demo`
- `openui_playground` and `openui_examples`

The [last revision with these extensions](https://github.com/ronaldtebrake/drupal_mcp_apps/tree/3f667de52a2e1dcbdc75a3b0558beebab9c5d25b)
remains available for existing deployments. If your site depends on an
extension, stay on that revision until you can migrate it. Updating this
repository does not run an uninstall or remove site data. Remove bookmarks
to the retired preview page.

## Sites using OAuth

The legacy `drupal/mcp_apps` package no longer installs OAuth modules.
If your site uses any of the packages below, list them in the **site’s
root Composer project before updating**. Keep the constraints compatible
with your installed versions and review the proposed changes with
`composer update --dry-run` before applying them.

- `drupal/mcp_server_oauth-mcp_server_oauth`
- `drupal/simple_oauth`
- `e0ipso/simple_oauth_21`

The local Umami installers do not use these packages.

## Standalone renderer

Install [OpenUI for Drupal](https://www.drupal.org/project/openui). If the site
already uses `mcp_apps_openui`, leave it enabled while running database
updates. The [compatibility module](../modules/mcp_apps_openui/README.md)
transfers the settings and tool configuration to the standalone renderer
and its MCP adapter. Then rebuild caches.

The root `drupal/mcp_apps` Composer package retains the older MCP SDK
pins and patches for legacy installations. New Umami sites use the
[standalone adapter’s dependencies](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md#mcp-adapter)
and only the two Umami modules from this checkout. Keep those dependency
sets in separate projects.
