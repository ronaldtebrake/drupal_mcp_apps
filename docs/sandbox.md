# Dinner picker in the browser

[Open the hosted dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [Renderer project](https://www.drupal.org/project/openui) · [Build and browser tests](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml)

Favourite the pasta, show ingredients, and click **Next recipe** four times.
The same watercress soup card stays mounted. The pasta’s heart returns with
the pasta. **View Recipe** reads the ingredients and method from Umami.
Open **Inspect OpenUI Lang** to see the program and watch the state change.

## What runs where

GitHub Pages serves the static files. On the first visit a modern browser
downloads about 21 MB, including PHP 8.4 WebAssembly and a disposable Drupal
11.4.15 Umami site. The [worker](../examples/sandbox/worker.js) opens a fresh in-memory SQLite
database for each page load. Refreshing resets the comparison and favourites.
No account, model key or local installation is required.

The [same dinner picker](../examples/umami-codex/browser/picker.mjs) used in the MCP
example builds an OpenUI Lang program from the readable recipe catalog.
The [host](../examples/sandbox/app.js) runs the unmodified browser renderer from the separate
[drupal/openui repository](https://git.drupalcode.org/project/openui/-/tree/1.0.x).
Its `@Set` actions select the recipe and ingredient fields. The
[worker transport](../examples/sandbox/transport.js) sends each selected composition to the
[Drupal kernel](../examples/sandbox/sandbox.php) in this tab. The Umami reader account, OpenUI
content bindings, access checks, card view mode, Twig templates and Drupal
behaviours are active. A sandboxed iframe displays the result.

The program is preset. This experience makes no model calls and opens no MCP
endpoint. [Run the local MCP host](../examples/umami-site/README.md) to inspect the
actual MCP exchange, or [watch Drupal AI Chatbot and an MCP App](buildathon/README.md).

## Build and test

Follow the [two-checkout instructions](../README.md#run-the-replay-locally).
Use Node.js 24.18+ with npm 11.16+, Bash, PHP 8.3 with GD (including AVIF),
Zip, SQLite 3.45+ and the [site requirements](../examples/umami-site/README.md),
Composer 2, Chrome and Python 3. From `drupal_mcp_apps`, run

```sh
cd examples/sandbox
npm ci
npm run build -- ../../../picker-public
python3 -m http.server 8922 --bind 127.0.0.1 --directory ../../../picker-public
```

Open [the local sandbox](http://127.0.0.1:8922/). From a second terminal
in `examples/sandbox`, run `npm run smoke -- http://127.0.0.1:8922/`.
Use Ctrl+C to stop the server. Choose a new output directory for each build.

The [workflow](../.github/workflows/sandbox.yml) builds from a fresh demo
installation, runs the interaction checks and publishes only the generated
output. It never uses an existing site's database. The site archive is
public, so use only stock demonstration content. The [packager](../examples/sandbox/pack.php)
clears credentials, sessions, logs, caches and site keys from a database
copy, vacuums it, and replaces the installation settings. It includes the
five recipe photos and [prebuilt Drupal image styles](../examples/sandbox/images.php) because
the browser's GD build cannot reliably encode AVIF. The browser-specific
[service provider](../examples/sandbox/settings.php) runs render contexts synchronously because
this PHP build lacks native fiber switching.

[Credits and notices](https://ronaldtebrake.github.io/drupal_mcp_apps/credits.txt)
include the PHP runtime, fonts and recipe photo attribution.
