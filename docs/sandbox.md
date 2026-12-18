# Dinner picker in the browser

[Open the hosted dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [Renderer project](https://www.drupal.org/project/openui) · [Build and browser tests](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml)

## Try the sandbox

**[Stream reply](https://ronaldtebrake.github.io/drupal_mcp_apps/#stream)**

Watch the pasta appear while OpenUI Lang for the soup is still coming in.
Choose **Pause stream**, favourite the pasta and open **Inspect OpenUI Lang**.
The program ends partway through the `soup` statement. **Resume stream**
completes it. The same pasta card keeps its heart when the soup appears.
Choose **Replay stream** to watch again or continue with **Find a quicker main**.

The stream replays the [first reply](buildathon/evidence/first.openui) at a
slower pace. The recording captured the preview requests, so the sandbox can
reproduce their order. The chunk sizes and delays are specific to this demo.

**[`@Set` in Browse mains](https://ronaldtebrake.github.io/drupal_mcp_apps/)**

Favourite the pasta, choose **Show ingredients** and click **Next recipe** four
times. The matching ingredients change, the soup stays mounted and the pasta
returns with its heart. **View Recipe** reads the ingredients and method
from Drupal. Open **Inspect OpenUI Lang** to watch the selection (`$index`)
and ingredient visibility (`$expanded`) change without a new conversation turn.

**[`@ToAssistant` in Chat follow-up](https://ronaldtebrake.github.io/drupal_mcp_apps/#follow-up)**

Favourite the soup. Open **Inspect OpenUI Lang** to see the button in the
[first reply](buildathon/evidence/first.openui), then click **Find a quicker main**.
The button passes its visible question to the sandbox once. The sandbox
matches that question to the next [recorded turn](buildathon/evidence/recording.json)
and displays the reply. Both replies are from the Drupal AI Chatbot session in
the [film](buildathon/README.md). There is no live model or MCP server here.

**Incremental editing in the same follow-up**

The pasta bake changes to garlic mushrooms on toast. Look for the soup’s
heart, then inspect the [one-line edit](buildathon/evidence/edit.openui)
and merged program. Only `main` changes, from node 3 to node 20. The viewer
keeps the original soup card (node 4) mounted. **Bring pasta back** starts
the exchange again in the same preview. Any hearts you selected are local
to that preview. The [Umami shortlist behaviour](../modules/openui_umami/ui/shortlist.js)
remembers favourites independently of OpenUI state.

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

For **Stream reply**, the [replay code](../examples/sandbox/stream.js)
feeds cumulative OpenUI Lang source to `renderer.update()` with
`streaming: true`. The [streaming parser](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/stream-parser.js)
resolves the layout first and then the main. The sandbox waits for Drupal to
render the pasta before sending the soup statement in smaller chunks. The
renderer skips duplicate previews while that statement is incomplete.
The last update uses `streaming: false` for full validation. Only then
can the follow-up button send a question.

For **Chat follow-up**, the [build](../examples/sandbox/build.mjs) extracts the
questions, text and OpenUI Lang blocks from the recording. The host calls
`renderer.triggerAction()` and receives the question through `onToAssistant`.
When that dispatch completes, it passes the recorded assignment to
`renderer.patch()`. The [renderer](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/patch.js)
uses OpenUI Lang’s `mergeStatements`. Drupal validates and renders the full
pair again. The [preview](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/preview-frame.js)
replaces just the changed column. The heart lets you see what stayed in place.

The sandbox [recreates the extra mushroom recipe](../examples/sandbox/follow-up.php)
with Umami’s mushroom photo and a demo ingredient list and method. The build
checks the three recipe IDs, titles and total times against the recorded example.
The reusable Drupal module and the local MCP installation contain no such addition.

[Run the local MCP host](../examples/umami-site/README.md) to inspect the MCP
exchange. For a live model, see [Drupal AI Chatbot setup](buildathon/README.md#install-on-drupal).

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
installation and [tests the sandbox in Chrome](../examples/sandbox/smoke.mjs)
before publishing the generated output. The checks compare the four
compositions sent to the Drupal worker against the recording. They also
verify that the first card stays mounted when the second arrives, the soup
survives the edit, and no interaction requires another network request.
It never uses an existing site's database. The site archive is
public, so use only demonstration content intended for publication. The [packager](../examples/sandbox/pack.php)
clears credentials, sessions, logs, caches and site keys from a database
copy, vacuums it, and replaces the installation settings. It includes the
six recipe photos and [prebuilt Drupal image styles](../examples/sandbox/images.php) because
the browser's GD build cannot reliably encode AVIF. The browser-specific
[service provider](../examples/sandbox/settings.php) runs render contexts synchronously because
this PHP build lacks native fiber switching.

[Credits and notices](https://ronaldtebrake.github.io/drupal_mcp_apps/credits.txt)
include the PHP runtime, fonts and recipe photo attribution.
