# Ask Umami in MCP Apps

The [one-command demo](../../examples/umami-site/README.md) sets up the local
site, three required MCP contributions and a dedicated account. No Drupal AI
provider or key is needed.

| Tool | Purpose | Visibility |
| --- | --- | --- |
| `openui_umami_catalog` | Read up to 24 accessible recipes, component contracts and a working OpenUI example | Model and app |
| `openui_umami_open` | Open `ui://drupal/openui-umami` with `program` and optional `question`. Omit the program for the prewritten example | Model and app |
| `openui_umami_render` | Validate, render and resolve local assets | App |
| `openui_umami_generate` | Optional Drupal AI generation | App |

For [AI clients that support MCP Apps](../../examples/umami-site/README.md#connect-an-ai-client),
the catalog recommends `tool_api__component_composer_open` when the viewer
is installed, enabled and accessible. The generic viewer can combine switches
with visible follow-up questions. Otherwise the catalog recommends the
standalone Umami app described below.

The agent supplies OpenUI Lang with static Drupal components and an optional
[boolean layout switch](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/interactions.md). The app parses cumulative
`arguments.program` snapshots from `ui/notifications/tool-input-partial`.
A final input or a result alone also works. A matching final result never
restarts the example or triggers a second render. Drupal rechecks access and
loads native entities and fields. Approved links use the host’s `openLink`.

The [local host](../../examples/mcp-umami-host/README.md#live-local-generation)
can stream output directly from an optional GGUF model. The default editor
streams labelled playback without invoking a model.

## Existing site

Install the [Umami module](../openui_umami/README.md) and the
[MCP dependencies and patches](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md#mcp-adapter).
The required open contributions are
[MCP Server !89](https://git.drupalcode.org/project/mcp_server/-/merge_requests/89),
[Tool API !206](https://git.drupalcode.org/project/tool/-/merge_requests/206), and
[MCP Server Tool Bridge !28](https://git.drupalcode.org/project/mcp_server_tool_bridge/-/merge_requests/28).
The HTTP-only Umami demo does not need these dependencies.

From the Drupal project root:

```sh
php -d memory_limit=512M vendor/drush/drush/drush.php en openui_umami_mcp -y
php -d memory_limit=512M vendor/drush/drush/drush.php role:perm:add umami_demo 'access mcp server'
php -d memory_limit=512M vendor/drush/drush/drush.php cr
```

The generated demo role already has `use mcp apps composer`,
`render openui content`, `generate openui umami`, and `access content`. On other
sites, grant those permissions as well as `access mcp server` to the intended
authenticated account.

See the [local host and protocol tests](../../examples/mcp-umami-host/README.md).
