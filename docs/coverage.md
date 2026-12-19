# Timing the OpenUI stream

See the [judge’s guide](compatibility.md) for native component counts and [language coverage](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/docs/coverage.md) for the renderer tests.

## Reproduce the checks

With the [Umami demo](../examples/umami-site/README.md) running, use

```sh
node examples/mcp-umami-host/test-agent.mjs
node examples/mcp-umami-host/measure-stream.mjs --assert
```

The [timing check](../examples/mcp-umami-host/measure-stream.mjs) sends local
source at 400 and 1,000 bytes per second over the MCP renderer. It checks that
the renderer returns a card with resolved assets before the last byte at both
speeds. The measurement excludes browser paint and model generation.

## What changed in the stream

The original preview retrieved many small stylesheet and script assets one
at a time over MCP. The [manifest](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/src/AssetManifest.php) can now include
up to 192 KiB of newly attached or changed files. Unchanged versioned assets
can come from the session cache. Larger files use the existing chunk API.

In a local comparison, the same driver sent a 1,351-byte, two-card program
to two stock Umami installations on one Mac. Each column reports the first
preview with a card and resolved assets. The last column is the time the
driver finished supplying the source to the updated renderer.

| Input rate | Before | With bundled assets | Last source byte |
| --- | ---: | ---: | ---: |
| 400 bytes/s | 1,675 ms | 887 ms | 3,377 ms |
| 1,000 bytes/s | 1,470 ms | 415 ms | 1,352 ms |

These are individual local runs. Host transport, caches and hardware affect
the result. The [recorded model run](showcase.md) uses a longer, interactive
program and reports bytes independently of this fixed-rate check.
