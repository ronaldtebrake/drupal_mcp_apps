# Compatibility module

The OpenUI implementation now lives in the standalone `drupal/openui` package at
[OpenUI for Drupal](https://git.drupalcode.org/project/openui/-/blob/1.0.x/README.md). This module retains only an
upgrade hook for sites that already enabled `mcp_apps_openui`.

Make the `openui` module available to Drupal through Composer, then run
`drush updb` before trying to enable it manually. The update installs OpenUI,
transfers the configured theme and existing tool configuration, preserves role
permissions and disabled tools, and changes their configuration dependencies.
It leaves site content unchanged. See the [upgrade notes](../../docs/upgrade.md) before updating older sites.

After updating custom module dependencies to `openui:openui`, uninstall this
compatibility module. Its uninstall does not remove OpenUI's app registration.
New installations should enable `openui` directly.
