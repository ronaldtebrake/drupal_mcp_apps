# Dinner picker in the browser

[Open the hosted dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [Renderer project](https://www.drupal.org/project/openui) · [Build and browser tests](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml)

## Follow the walkthrough

Choose **Watch 2 min** for the captioned walkthrough or **Watch 1 min** in the footer for the short showcase. [Chapters and transcripts](buildathon/Showcase.md) cover both films. To follow the same pair, start in a fresh tab at **Dinner picker**.

1. **Keep the soup.** Choose **Find a quicker main** and then **Review these recipes**. Select **Restricted reader**. Drupal switches the preview to a second account without permission to render content through OpenUI. Try **Editor · Español** to see the translation. Return to **Editor · English** to plan the menu.
2. **Try the component browser.** Choose **Compatibility → Standard library**. Under **OpenUI component**, select **ImageGallery**, then **Table**. Click **Toast first**. Only the Twig preview changes. Select **Close** to return to Review.
3. **Plan these dishes.** Use this link in Review to carry the two recipe IDs into Meal planner. The menu name is **Dinner in a hurry**. At the ten-minute limit, four recipes qualify and OpenUI suggests the toast and soup.
4. **Filter the View.** Choose **Up to 5 minutes**. The **Recipes** table shrinks from four rows to two. Only toast and pasta qualify. Return to **Up to 10 minutes** to bring back the soup. Open **Prep time** to compare the same results in minutes per recipe.
5. **Save the pair.** Choose **Review two dishes** and check both titles. Only **Create local draft** saves the unpublished menu. OpenUI renders its references using **Guest menu**, **Kitchen**, **Shopping list** and **Print layout**. Try ticking an ingredient.
6. **See a living answer.** In **Guest menu**, select **Edit a recipe**. Change the toast’s prep time from 3 to 12 minutes and choose **Save revision**. The saved menu still has both dishes and shows the new time. Select **View matches**. Only the soup meets the ten-minute limit. Select **15 min** to bring the toast back, then **All dishes** to return to the full menu.
7. **Arrange the Canvas draft.** Choose **Create Canvas page**, set the toast to **Kitchen** and select **Move up** for the soup. The film shows the full editor on a separate Drupal installation with the same recipes and revision. The sandbox lets you make those edits here using the block controls.

The films also show a [recorded Codex session](buildathon/evidence/MCP-App-continuous.mp4). Its MCP App uses the same OpenUI renderer for Drupal cards. The browser demo runs independently of Codex.

## Try the live form

Opening [Meal planner directly](https://ronaldtebrake.github.io/drupal_mcp_apps/#live) starts **Friday supper** with the first two results in the View. **Plan these dishes** gives the reviewed pair priority whenever both qualify. In either case, **See OpenUI source** reveals the [sample program](../examples/sandbox/planner.js). It uses all 14 names in the [OpenUI syntax guide’s common signatures](https://www.openui.com/docs/openui-lang/syntax). The planner reads current recipe titles and times from Drupal in this tab.

1. Choose **Next pair**. Local OpenUI state changes the two suggested dishes. The View count stays the same.
2. Select **Up to 5 minutes**. The approved `quick_recipes` View runs again. In a fresh tab, four matches become two. Use the arrow keys to switch between the table and chart.
3. Clear the name and select **Review two dishes**. Check the validation message. Type a sample name, review again and confirm **Create local draft** to see the view modes and Canvas option.

The [host](../examples/sandbox/live.js) runs the approved query and requests a review. Drupal rechecks the recipe references. The single-use confirmation stays in host memory and expires if the review changes. No field value goes to a model or external endpoint.

## Check compatibility

Open [Compatibility](https://ronaldtebrake.github.io/drupal_mcp_apps/#compatibility). The panel gives you three ways to try the renderer.

1. Choose **Standard library** and select any of the 82 standard calls. The source is read-only. Compare it with the live Twig output. Try `DatePicker` for Drupal form elements or `ScatterChart` for an SVG plot. Expand **View chart data** to see the same points in a table. Related calls share examples, so `Point` shows how its values feed a chart.
2. Choose **Buildathon card** and change the sample value 188. Select **Stream in Drupal**. The button returns one local selection.
3. Choose **Numbered list** and swap the dishes. Run the program again to check the order. The two editable samples use a restricted library of eight native elements. They cannot request recipe data.

The [build check](../examples/sandbox/catalog-check.php) renders examples covering 74 installed components as the limited demo reader. The browser then restricts the recipe library to three content components, the editor to eight elements and the live library to 57 elements. Standard library and Meal planner use that live library. The planner has its own approved View and review action.

The live adapter passes **12/12 interaction cases and 59/59 program and validation cases** with the upstream test library and simulated tools. These 71 checks are separate from the 82 standard component calls. See the [inventory, tests and limits](compatibility.md).

## Explore the dinner picker

1. **Watch the first reply.** Drupal renders the pasta while the soup statement is still arriving. The stream finishes automatically. To look closer, click **Pause on first card** during loading. Open **Inspect OpenUI Lang** and check where the program stops, then click **Resume stream**.
2. **Favourite both recipes.** Click **Find a quicker main**. The button passes its visible question through `@ToAssistant` once. The sandbox matches the question to the [recorded turn](buildathon/evidence/recording.json). Its [one-line edit](buildathon/evidence/edit.openui) changes `main` from pasta (node 3) to garlic mushrooms on toast (node 20). The soup (node 4) stays in place with its heart.
3. **Keep browsing the same pair.** Click **Show ingredients** and **Next recipe**. The pasta returns with its heart and ingredients. Keep cycling through the five mains. The inspector shows the live values of `$index` and `$expanded`. **View Recipe** opens Drupal’s ingredients and method.
4. **Replay from start** restarts the conversation in the same preview. The [Umami shortlist behaviour](../modules/openui_umami/ui/shortlist.js) remembers hearts independently of OpenUI state. Refresh the page to clear them.

## Experiment with a real Drupal site

- [Review](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) compiles
  two compact aliases from Drupal’s catalog. The shorter program is a
  hand-authored equivalent of the recording. Compare the full expansion,
  then try the 23-byte edit `main = RecipeCard("20")`. Byte counts measure
  UTF-8 source only, excluding prompts, model tokens and Drupal assets.
- On the Dinner picker, **Review these recipes** carries over your selected
  main. Alternatively choose **Find a quicker main** in Review. In **Edit
  in Drupal**, choose either recipe and save its English title, difficulty
  or preparation time. The editor creates a published revision in this
  disposable database. **Editor · Español** resolves the existing translation where
  available. **Restricted reader** clears the preview and replays the program for
  an account without content rendering permission.
- To save directly from Review, choose **Editor · English** and **Save as draft**.
  Review the selected dishes, then confirm. [OpenUI drafts](https://github.com/ronaldtebrake/drupal_mcp_apps/tree/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_drafts)
  consumes a single-use token and saves a title and ordered node references.
  Drupal reopens the saved selection with the current access checks.
- On the saved menu choose **Edit a recipe**. Change the mushroom toast
  from 3 to 12 minutes of prep. The menu refreshes and runs the 10-minute
  View again. The toast stays in the collection but leaves those results.
  In **Guest menu**, **View matches** intersects the saved IDs with the
  fresh View results. OpenUI renders just the soup at **10 min**. At **5 min**
  neither dish qualifies. At **15 min** both cards return. **All dishes**
  keeps the full preview mounted while you check membership. Changing
  the preview never edits the collection or calls a model. Other view modes
  and Canvas always use the full pair.
- Try **Guest menu**, **Kitchen**, **Shopping list** and **Print layout**.
  Each [display](https://github.com/ronaldtebrake/drupal_mcp_apps/tree/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_recipe_modes)
  uses Drupal formatters. Checklist selections are local to the current
  display. Quantities remain grouped by dish. Print uses the text from the
  rendered print view mode so the browser can paginate the paper copy.
- **Create Canvas page** makes a separate unpublished page in Drupal Canvas.
  Each reference becomes a card block with its own UUID. Set the toast
  to **Kitchen**, move it down and return to the menu. Open the Canvas
  page again. The saved block order and view modes survive reopening.
  The source collection keeps its original order.
  **See the full editor** displays a screenshot. [Install Studio locally](../examples/umami-site/README.md#drupal-studio-and-canvas)
  to open the full editor with Layers, autocomplete and display selection.
- [Drupal Views](https://ronaldtebrake.github.io/drupal_mcp_apps/#views)
  discovers the exposed filters of the Drupal View. Set the limit to
  15 minutes, **Easy** and **Main courses**. OpenUI binds the controls to
  state and runs the [approved query](https://github.com/ronaldtebrake/drupal_mcp_apps/tree/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_views)
  again. The adapter returns up to six readable IDs. Each card is checked
  again on render. The limit excludes cooking time.

The live counters start when replay begins after Drupal boots. First-card
time ends when the renderer delivers the first populated HTML with its
assets. It excludes painting time. The iframe observes DOM node identity
after Drupal behaviours attach, counting marked slots or whole regions.
The one-line edit and picker initialization are separate DOM updates.
The static demo has no model connection.

## What runs where

GitHub Pages serves the static files. On the first visit a modern browser
downloads about 24 MB, including PHP 8.4 WebAssembly and a disposable Drupal
11.4.15 Umami site with Canvas 1.14.2. The [worker](../examples/sandbox/worker.js) opens a fresh in-memory SQLite
database for each page load. Refreshing resets the comparison, favourites, recipe edits and drafts.
The audience selector switches between real Drupal accounts inside this
public, disposable fixture. Anyone with the archive can read its database.
Never place confidential data in it.
No account, model key or local installation is required.

The [same dinner picker](../examples/umami-codex/browser/picker.mjs) used in the MCP
example builds an OpenUI Lang program from the readable recipe catalog.
The [host](../examples/sandbox/app.js) runs the unmodified browser renderer from the
[pinned drupal/openui revision](https://github.com/ronaldtebrake/drupal_mcp_apps/tree/d9be8f2f6962bd3a88e28d08fdb93b94afd35410).
Its `@Set` actions select the recipe and ingredient fields. The
[worker transport](../examples/sandbox/transport.js) sends each selected composition to the
[Drupal kernel](../examples/sandbox/sandbox.php) in this tab. The Umami demo account, OpenUI
content bindings, access checks, card view mode, Twig templates and Drupal
behaviours are active. A sandboxed iframe displays the result.

The [replay code](../examples/sandbox/stream.js)
feeds cumulative OpenUI Lang source to `renderer.update()` with
`streaming: true`. The [streaming parser](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/ui/stream-parser.js)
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
`renderer.patch()`. The [renderer](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/ui/patch.js)
uses OpenUI Lang’s `mergeStatements`. Drupal validates and renders the full
pair again. The [preview](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/ui/preview-frame.js)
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

## Privacy and the public bundle

Anyone can download and unpack the whole fixture. The sample accounts,
recipe content and Drupal configuration are public. The restricted reader
demonstrates a rendering permission check inside the tab. It cannot protect
information distributed in the archive. Use sample text only.

GitHub Pages receives ordinary requests for static files. The film and captions
load on demand. External project links open the linked sites. The app runs
PHP and SQLite in a worker and passes interactions to it in memory. It has
no provider credentials, remote chat connection or analytics. Reloading
starts a new worker with a fresh salt and resets edits and drafts. The browser
may cache downloaded static assets.

The [packager](../examples/sandbox/pack.php) starts with a fresh Umami
installation. It clears account and notification addresses, passwords,
login history, sessions, caches, logs and site keys from a database copy,
then vacuums it. Only the two sample readers keep their account names.
The installer’s passwords and keys are checked against the
finished archive. Only the browser settings template and selected media ship.

The [release audit](../examples/sandbox/audit.php) checks the public file list,
unpacks both compressed payloads, verifies the PHP templates and inspects
SQLite records and raw bytes. It rejects unexpected files, common credential
patterns and build paths. It allows upstream author credits. Pattern checks
can miss unfamiliar formats. Review new content and recordings before release.

## Build and test

Follow the [two-checkout instructions](../README.md#run-the-replay-locally).
Use Node.js 24.18+ with npm 11.16+, Bash, PHP 8.3 with GD (including AVIF),
Zip, SQLite 3.45+ and the [site requirements](../examples/umami-site/README.md),
Composer 2, Chrome and Python 3. From `drupal_mcp_apps`, run

```sh
cd examples/sandbox
npm ci
php audit-test.php
npm run build -- ../../../picker-public
php audit.php ../../../picker-public
python3 -m http.server 8922 --bind 127.0.0.1 --directory ../../../picker-public
```

Open [the local sandbox](http://127.0.0.1:8922/). From a second terminal
in `examples/sandbox`, run all seven checks. For seeking in the film, use a static server with HTTP byte-range support. The basic Python server supports sequential playback.

```sh
npm run smoke -- http://127.0.0.1:8922/
node studio-smoke.mjs http://127.0.0.1:8922/
node story-smoke.mjs http://127.0.0.1:8922/
node coverage-smoke.mjs http://127.0.0.1:8922/
node standard-smoke.mjs http://127.0.0.1:8922/
node live-smoke.mjs http://127.0.0.1:8922/
node catalog-smoke.mjs http://127.0.0.1:8922/
```

Use Ctrl+C to stop the server. Choose a new output directory for each build.

The [workflow](../.github/workflows/sandbox.yml) builds from a fresh demo
installation and [tests the sandbox in Chrome](../examples/sandbox/smoke.mjs)
before publishing the generated output. The checks compare the first four
compositions sent to the Drupal worker against the recording. They also
verify that the first card stays mounted when the second arrives, the soup
survives the edit, and no interaction requires another network request. Studio checks the four recipe displays, the saved references, query membership after edits and Canvas block identities across a reorder.
The [walkthrough test](../examples/sandbox/story-smoke.mjs) restricts requests to
the initial static files and takes the browser offline. It tests both draft paths,
the 10 → 5 → 10 minute filter changes and the Canvas edits on a phone viewport. It checks cookies, web
storage, IndexedDB, Cache Storage and service worker registrations.

The [planner test](../examples/sandbox/live-smoke.mjs) verifies the form, local state, validation, View, table, chart, confirmed draft and Canvas handoff. The [compatibility test](../examples/sandbox/coverage-smoke.mjs) edits and streams the card and list, tests a local button and rejects unsupported calls in the editor. The [recipe inventory test](../examples/sandbox/catalog-smoke.mjs) exercises every recipe in both languages and rejects attempts to cross component libraries. The [standard library test](../examples/sandbox/standard-smoke.mjs) selects all 82 calls, checks the rendered Drupal IDs and exercises controls and Media in the examples. All four tests take the browser offline after loading the static files.

The packager includes all 11 recipe photos and [prebuilt Drupal image styles](../examples/sandbox/images.php) because
the browser's GD build cannot reliably encode AVIF. The browser-specific
[service provider](../examples/sandbox/settings.php) runs render contexts synchronously because
this PHP build lacks native fiber switching.

[Credits and notices](https://ronaldtebrake.github.io/drupal_mcp_apps/credits.txt)
include the PHP runtime, fonts and recipe photo attribution.
