# Dinner picker in the browser

[Open the hosted dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [Renderer project](https://www.drupal.org/project/openui) · [Build and browser tests](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml)

## Try the sandbox

1. **Watch the first reply.** Drupal renders the pasta while the soup statement is still arriving. The stream finishes automatically. To look closer, click **Pause on first card** during loading. Open **Inspect OpenUI Lang** and check where the program stops, then click **Resume stream**.
2. **Favourite both recipes.** Click **Find a quicker main**. The button passes its visible question through `@ToAssistant` once. The sandbox matches the question to the [recorded turn](buildathon/evidence/recording.json). Its [one-line edit](buildathon/evidence/edit.openui) changes `main` from pasta (node 3) to garlic mushrooms on toast (node 20). The soup (node 4) stays in place with its heart.
3. **Keep browsing the same pair.** Click **Show ingredients** and **Next recipe**. The pasta returns with its heart and ingredients. Keep cycling through the five mains. The inspector shows the live values of `$index` and `$expanded`. **View Recipe** opens Drupal’s ingredients and method.
4. **Replay from start** restarts the conversation in the same preview. The [Umami shortlist behaviour](../modules/openui_umami/ui/shortlist.js) remembers hearts independently of OpenUI state. Refresh the page to clear them.

## Experiment with a real Drupal site

- [Studio](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) compiles
  two compact aliases from Drupal’s catalog. The shorter program is a
  hand-authored equivalent of the recording. Compare the full expansion,
  then try the 23-byte edit `main = RecipeCard("20")`. Byte counts measure
  UTF-8 source only, excluding prompts, model tokens and Drupal assets.
- Rename recipe 4 or change its difficulty. The local editor saves a new
  English revision and opens a fresh session with unchanged OpenUI.
  **Español** uses the existing Spanish translation. **Restricted** replays
  the same composition as an account without content rendering permission.
  It clears the old preview before requesting a new one.
- Return to **English** and choose **Save as draft**. The first step
  reviews the current selection. Confirming submits a one-use token to
  [OpenUI drafts](https://git.drupalcode.org/project/openui/-/tree/1.0.x/modules/openui_drafts).
  Drupal stores a title and ordered node references and reads the new node
  back to verify that it is editable and unpublished.
- [Prep time](https://ronaldtebrake.github.io/drupal_mcp_apps/#views) binds
  `$minutes` to an approved [Views query](https://git.drupalcode.org/project/openui/-/tree/1.0.x/modules/openui_views).
  The source shows the starting value, and the header shows the current
  store value. The filter counts preparation time only. It can return up to
  six readable recipe IDs. The renderer rechecks each selected card.
- [Challenge Drupal](https://ronaldtebrake.github.io/drupal_mcp_apps/#challenge)
  sends real requests for an inaccessible draft, an unexposed field, an
  unknown component, an unexpected prop and a stale edit. Each check requires
  a specific Drupal rejection. The last test starts a partial preview and
  cancels the renderer before Drupal responds.

The live counters start when replay begins after Drupal boots. First-card
time ends when the renderer delivers the first populated HTML with its
assets. It excludes painting time. The iframe observes DOM node identity
after Drupal behaviours attach, counting marked slots or whole regions.
The one-line edit and picker initialization are separate DOM updates.
The static demo has no model connection.

## What runs where

GitHub Pages serves the static files. On the first visit a modern browser
downloads about 21 MB, including PHP 8.4 WebAssembly and a disposable Drupal
11.4.15 Umami site. The [worker](../examples/sandbox/worker.js) opens a fresh in-memory SQLite
database for each page load. Refreshing resets the comparison, favourites, recipe edits and drafts.
The audience selector switches between real Drupal accounts inside this
public, disposable fixture. Anyone with the archive can read its database.
Never place confidential data in it.
No account, model key or local installation is required.

The [same dinner picker](../examples/umami-codex/browser/picker.mjs) used in the MCP
example builds an OpenUI Lang program from the readable recipe catalog.
The [host](../examples/sandbox/app.js) runs the unmodified browser renderer from the separate
[drupal/openui repository](https://git.drupalcode.org/project/openui/-/tree/1.0.x).
Its `@Set` actions select the recipe and ingredient fields. The
[worker transport](../examples/sandbox/transport.js) sends each selected composition to the
[Drupal kernel](../examples/sandbox/sandbox.php) in this tab. The Umami demo account, OpenUI
content bindings, access checks, card view mode, Twig templates and Drupal
behaviours are active. A sandboxed iframe displays the result.

The [replay code](../examples/sandbox/stream.js)
feeds cumulative OpenUI Lang source to `renderer.update()` with
`streaming: true`. The [streaming parser](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/stream-parser.js)
resolves the layout first and then the main. The sandbox waits for Drupal to
render the pasta before sending the soup statement in smaller chunks. The
[build](../examples/sandbox/build.mjs) reads the 589 ms interval between
the two card requests from the recording. The replay uses that interval for
the soup statement. Its individual chunks are reconstructed. Browser and
Drupal rendering time vary by device. The renderer skips duplicate previews
while the statement is incomplete.
The last update uses `streaming: false` for full validation. Only then
can the follow-up button send a question.

The build extracts the
questions, text and OpenUI Lang blocks from the recording. The host calls
`renderer.triggerAction()` and receives the question through `onToAssistant`.
When that dispatch completes, it passes the recorded assignment to
`renderer.patch()`. The [renderer](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/patch.js)
uses OpenUI Lang’s `mergeStatements`. Drupal validates and renders the full
pair again. The [preview](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/preview-frame.js)
replaces just the changed column. The heart lets you see what stayed in place.

After the edit, the host passes the accepted main’s ID to the dinner picker
and updates the same renderer. The picker adds a collapsed ingredients region
below the unchanged pair. This fifth preview belongs to the sandbox. The
inspector keeps the merged chatbot reply separate from the picker program.
The original MCP App still starts with four mains. The sandbox starts with
the quicker main followed by those same four.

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
in `examples/sandbox`, run both checks.

```sh
npm run smoke -- http://127.0.0.1:8922/
node studio-smoke.mjs http://127.0.0.1:8922/
```

Use Ctrl+C to stop the server. Choose a new output directory for each build.

The [workflow](../.github/workflows/sandbox.yml) builds from a fresh demo
installation and [tests the sandbox in Chrome](../examples/sandbox/smoke.mjs)
before publishing the generated output. The checks compare the first four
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
