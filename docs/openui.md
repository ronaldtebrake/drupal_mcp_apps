# OpenUI examples

For the Buildathon film and the four-main dinner picker, [start here](../README.md).
This page covers a separate streaming comparison, the playground and development.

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
For a standalone playground, make `modules/openui_playground` and
`modules/openui_examples` from this checkout available under your site's
`web/modules/custom`. Copy or symlink just those directories. For
[Ask Umami](../modules/openui_umami/README.md), use `modules/openui_umami`.
For the [MCP App](../modules/openui_umami_mcp/README.md), also provide
`modules/openui_umami_mcp` and follow OpenUI’s MCP patch instructions.
Use the installer above for an isolated site with the matching dependencies.

If you already deploy this entire project, Drupal can discover its submodules
directly. Keep one copy of each module and rebuild Drupal caches after a move.
The Commerce project and OpenUI's MCP adapter currently pin different PHP SDK
versions. Avoid combining their Composer requirements in one site.

## Try the playground

```sh
vendor/bin/drush en openui_playground openui_examples -y
```

Open `/admin/content/openui/playground`. Edit props or OpenUI source, compare
mobile and desktop widths, and select **Replay example stream**. The replay is
labelled. It streams recorded source through the real Drupal renderer, without
calling an LLM.

For live generation from the official OpenUI CLI scaffold, see the
[CLI integration example](../examples/openui-cli/README.md).

## Development

From this repository root, use `npm ci`, `npm run build` and
`npm run test:openui`. Reinstall after changing the sibling renderer because
npm copies the local package. Run `npm run check:cli` to install the separate
CLI dependencies, regenerate its specification, run tests, build and type-check.

Run the Drupal tests under `modules/openui_*/tests/src` with Drupal core-dev,
the [OpenUI test setup](https://git.drupalcode.org/project/openui/-/blob/1.0.x/CONTRIBUTING.md#php-tests) and
the matching MCP patches. Make `tests/modules/openui_umami_test` available to
Drupal for the deterministic AI tests.
