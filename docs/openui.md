# OpenUI with Drupal Umami

For the Buildathon film, [start here](../README.md#quick-start-for-judges).
Try the [streaming reply](https://ronaldtebrake.github.io/drupal_mcp_apps/#stream),
[`@Set` in the picker](https://ronaldtebrake.github.io/drupal_mcp_apps/) and
[`@ToAssistant` with a recorded incremental edit](https://ronaldtebrake.github.io/drupal_mcp_apps/#follow-up)
in the [browser sandbox](sandbox.md) without a key or installation.
This page covers a separate streaming comparison, the Umami site and development.

Keep this checkout and [drupal_openui](https://git.drupalcode.org/project/openui/-/blob/1.0.x/README.md) side
by side. Run commands from `drupal_mcp_apps` unless a section says otherwise.

**“Which dinner for four takes less prep?”** The pasta bake and the curry
both take 25 minutes. Prep takes five minutes for the pasta and ten
for the curry. Watch the first card appear while the agent writes the second,
then switch between the comparison and the recipes without another model call.

[![A local model streams two Drupal recipe cards and their timings](umami-stream.webp)](showcase.md)

*Live generation on Drupal Umami, excerpt at 1.5× speed. Recipe photos by
Keith Jay via Drupal, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).*

[Demo walkthrough](showcase.md) · [Language coverage and tests](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md) · [Renderer API](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md)

## Try the MCP App

Use PHP 8.3+, Composer 2, Git, SQLite 3.45+, Node 22+ and npm. Installation
requires internet access and a new directory. From this checkout run

```sh
bash examples/umami-site/judge.sh /tmp/openui-judge
```

1. Open [the local app](http://127.0.0.1:8921/) and choose **Try OpenUI**.
2. Select **Stream to MCP App**. Watch the first card arrive, then both sets
   of fields. The inspector reports the byte count at the first card.
3. Use **Show cards only** and **Compare timings**. The inspector shows
   `$compact` change. Follow **View recipe** to Drupal.

This path uses labelled playback through the renderer. **No model or API
key is required.** For live generation, [run a local GGUF model](../examples/mcp-umami-host/README.md#live-local-generation)
or choose **Connect agent** to use an MCP client with its own model.

[Setup and restart](../examples/umami-site/README.md) · [Reproduce the timing check](coverage.md#reproduce-the-checks)

## Use an existing site

Install [OpenUI](https://git.drupalcode.org/project/openui/-/blob/1.0.x/README.md#install-this-checkout) first.
Copy or symlink [`openui_umami`](../modules/openui_umami/README.md) from
`modules/` into `web/modules/custom`. For the [MCP App](../modules/openui_umami_mcp/README.md),
also provide `openui_umami_mcp` and follow the module’s [MCP setup](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md#mcp-adapter).
When copying a module, include [LICENSE.txt](../LICENSE.txt) and
[THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md) alongside its browser
bundle. Keep one copy of each module and rebuild caches after a move.
The [disposable installer](../examples/umami-site/README.md) handles this
automatically.

## Development

From this repository root, run `npm ci`, `npm run build`, `npm run test:openui`
and `npm run test:ui`. Reinstall after changing the sibling renderer because npm
copies the local package. The build produces the Drupal block and the standalone
Umami MCP App. The generic MCP viewer is built in the Drupal module checkout.

To test the generic viewer using Drupal's MCP server, first provision the
[interactive dinner picker](../examples/umami-site/README.md#dinner-picker-and-interactive-viewer).
Run the following command from this repository with Python 3. It reads a recipe
through the limited account and checks the native card, assets and rejected input.

```sh
DRUPAL_ROOT=../openui-judge python3 tests/protocol_smoke.py
```

Run the Drupal tests under `modules/openui_*/tests/src` with Drupal core-dev,
the [OpenUI test setup](https://git.drupalcode.org/project/openui/-/blob/1.0.x/CONTRIBUTING.md#php-tests) and
the matching MCP patches. The deterministic AI provider lives in
`modules/openui_umami/tests/modules/openui_umami_test`. The demo installers
exclude the test directories.
