# Dinner for four, served by Drupal

**OpenUI for Drupal** turns a stream of OpenUI Lang into the site's own
Single Directory Components using Drupal's Render API and Twig. The MCP App
in this example is one host. The same renderer runs on a Drupal page or
through the [HTTP API](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md#browser-renderer).

## Watch the answer arrive

![The model writes a comparison and the first native recipe card appears before the second](umami-stream.webp)

This excerpt shows a local Llama 3 8B model writing a
[real comparison](dinner-for-four.openui). Playback here runs at 1.5×.
The model sees the readable recipe catalog, a sample layout and a constrained
vocabulary. Drupal loads each recipe and formats its fields. In this recording
the renderer returned the first card at **482 of 1,657 source bytes**.
The browser displayed it before the declaration for the second card arrived.
The byte count measures the first native preview callback, before browser paint.

Both recipes feed four and take 25 minutes. The pasta needs five minutes
of prep and the curry needs ten. The model never writes those numbers into
the interface. The fields come from Drupal.

## Run it locally

[Install a stock Umami demo](../examples/umami-site/README.md).
The first view is a prewritten example.

1. Choose **Try OpenUI** and then **Stream to MCP App**. Watch one card appear
   while the other column is empty. The hosted editor streams local source.
2. Select **Show cards only**. In the inspector, `$compact` becomes `true`.
   Select **Compare timings** to restore the six fields. The OpenUI runtime
   handles both changes without generating more text.
3. Choose **View recipe** on the pasta card. The link opens the original
   Umami page with the same photograph and timings.
4. For fresh output, use [live local generation](../examples/mcp-umami-host/README.md#live-local-generation)
   and select **Ask local model**. Try “Pasta bake or Thai green curry for four
   in 30 minutes? Which takes less prep?” Results depend on the catalog and model.

IDs in the recording belong to that installation. Use the editor or model host
to generate references for your site.

## Inspect the implementation

- [OpenUI Lang coverage](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md) maps syntax, slots, incremental edits,
  streaming, state and actions to tests and documents the boundaries.
- The [MCP input handler](../modules/openui_umami_mcp/ui/input.js) accepts
  partial and final arguments. [The controller](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/renderer.js) coordinates
  the parser, renderer and assets. [The switch](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/interactions.js)
  checks both layouts and runs the official OpenUI state runtime.
- [Drupal composition](https://git.drupalcode.org/project/openui/-/blob/1.0.x/src/Composer.php) resolves the native preview.
  Check the [working example](../examples/mcp-umami-host/README.md) with
  both partial and final-only input.

The animated excerpt is adapted from a recording of Drupal's demo site.
Recipe photographs `veggie-pasta-bake-umami.jpg` and
`thai-green-curry-umami.jpg` by Keith Jay via
[Drupal Umami](https://git.drupalcode.org/project/drupal/-/tree/11.x/core/profiles/demo_umami/modules/demo_umami_content/default_content)
are cropped by the theme and resized here. The excerpt is available under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
See also the [illustration credit](../modules/openui_umami/ui/ARTWORK.md).
