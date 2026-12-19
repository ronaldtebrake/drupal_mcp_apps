# OpenUI for Drupal — A native OpenUI Lang renderer for Drupal

Render streaming, interactive AI responses using Drupal’s existing Single Directory Components, Twig templates, view modes and access controls. The same renderer powers Drupal AI Chatbot and MCP Apps.

> [!IMPORTANT]
> **[OpenUI for Drupal](https://www.drupal.org/project/openui)** is the renderer. The [exact source used on GitHub Pages](https://git.drupalcode.org/project/openui/-/tree/0664f50e7a8709b70ef280e637740ff3fade648a) comes directly from the Drupal.org project’s `1.0.x` branch.
>
> **The `main` branch contains the demo.** It uses `drupal/openui` to render Umami recipe cards and includes the recordings, a local MCP Apps host and verification tools.

[Build a different integration](https://git.drupalcode.org/project/openui/-/blob/0664f50e7a8709b70ef280e637740ff3fade648a/docs/site-builders.md) with the renderer's Views row plugin, approved queries and Canvas blocks. This repository supplies the [Umami-specific content displays and editorial workflow](examples/umami-site/README.md#drupal-studio-and-canvas).

## Quick start for judges

[**Watch the two-minute walkthrough**](https://ronaldtebrake.github.io/drupal_mcp_apps/walkthrough.mp4) · [**Follow along in Drupal**](https://ronaldtebrake.github.io/drupal_mcp_apps/#dinner) · [One-minute showcase](https://ronaldtebrake.github.io/drupal_mcp_apps/showcase.mp4) · [Chapters and captions](docs/buildathon/Showcase.md)

OpenUI for Drupal renders AI replies with your site’s own components. We connected Drupal AI Chatbot to Umami, Drupal’s sample food magazine. Follow two recipes from a streaming reply through Meal planner to an editable Drupal Canvas page. The films also show the same renderer displaying Drupal cards in Codex through an MCP App.

[![Watch the OpenUI for Drupal walkthrough from recipe cards to a Canvas page.](docs/buildathon/OpenUI-for-Drupal-Extended.jpg)](https://ronaldtebrake.github.io/drupal_mcp_apps/walkthrough.mp4)

The browser demo replays the conversation and runs Drupal live in your tab. No installation, account or API key is needed. **Watch 2 min** opens the captioned walkthrough without losing your place.

1. Favourite the soup. Select **Find a quicker main**. A [one-line OpenUI edit](docs/buildathon/evidence/edit.openui) swaps the pasta for garlic mushrooms on toast. The soup keeps its heart.
2. Select **Review these recipes**. Select **Restricted reader**. Drupal switches the preview to a second account without permission to render content through OpenUI. Try **Editor · Español** to see the translation. Return to **Editor · English** to plan the menu.
3. **Try the component browser.** Choose **Compatibility → Standard library**. Under **OpenUI component**, select **ImageGallery**, then **Table**. Click **Toast first**. Only the Twig preview changes. Select **Close** to return to Review.
4. Choose **Plan these dishes** to take the toast and soup into Meal planner. Choose **Up to 5 minutes**. The **Recipes** table shrinks from four rows to two. Only toast and pasta qualify. Return to **Up to 10 minutes** to bring back the soup. Open **Prep time** to compare the same results in minutes per recipe.
5. Choose **Review two dishes**, check the toast and soup, then **Create local draft**. OpenUI renders the two saved references in four Drupal view modes. Try **Guest menu**, **Kitchen**, **Shopping list** and **Print layout**.
6. In **Guest menu**, select **Edit a recipe**. Change the toast’s prep time from 3 to 12 minutes and choose **Save revision**. The saved menu still has both dishes and shows the new time. Select **View matches**. Only the soup meets the ten-minute limit. Select **15 min** to bring the toast back, then **All dishes** to return to the full menu.
7. Select **Create Canvas page**. Set the toast block to **Kitchen** and choose **Move up** on the soup. The Canvas draft now serves soup first. The saved menu keeps its original order.

### Check OpenUI compatibility

Open [**Compatibility → Standard library**](https://ronaldtebrake.github.io/drupal_mcp_apps/?component=ScatterChart#compatibility) and choose any of the **82 OpenUI component calls**. Try `ScatterChart` to see how three calls work together. `Point` supplies each coordinate, `ScatterSeries` groups points and Drupal renders the plot and data table.

- **82/82 standard calls.** The live library matches the names and argument order of `@openuidev/react-ui` 0.20.3. Thirty example programs exercise the full set. [Meal planner](https://ronaldtebrake.github.io/drupal_mcp_apps/#live) combines all 14 names in the [syntax guide’s common signatures](https://www.openui.com/docs/openui-lang/syntax) in one program.
- **12/12 interactions and 59/59 program and validation cases.** The live Drupal adapter passes all 71 pinned OpenUI 1.0 checks with the upstream test library and simulated tools.
- **74/74 installed Drupal components.** The Umami demo build checks native rendering separately. The [coverage report](docs/compatibility.md) explains the counts, evidence and limits for each judging criterion.

For fresh model replies, [configure Drupal AI Chatbot](docs/buildathon/README.md#install-on-drupal) on a separate site.

### Change the answer without another model call

| Try it | What to check |
| --- | --- |
| [Review](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) | Choose **Find a quicker main**. Compact component calls reduce the first program from 406 to 170 UTF-8 bytes and the edit from 111 to 23. Expand the comparison to see the full program. |
| **Edit in Drupal** | Rename the soup and save an English revision. The card updates. The OpenUI still says `soup = RecipeCard("4")`. |
| **Editor · Español** and **Restricted reader** | Drupal serves the existing Spanish translation. A second Drupal account receives a permission denial and no preview HTML. |
| **Plan these dishes** | **Next pair** changes OpenUI state without rerunning the View. **Reset** returns to the reviewed pair at ten minutes. |
| **Save as draft** in Review | To skip the planner, review the names and confirm the draft directly. Both paths save an unpublished collection of references. |
| **Edit a recipe** | The saved menu reads the latest recipe revision. **View matches** renders only the dishes that meet the current prep limit. Filtering leaves the menu references unchanged. |
| **Guest menu**, **Kitchen**, **Shopping list** and **Print layout** | Four native Drupal displays use the same recipe references. Try ticking the ingredients or printing a sheet. |
| **Create Canvas page** | Choose a view mode for one block and move it. Each Canvas revision stores the order and display choices. The original collection keeps its order. |
| [Drupal Views](https://ronaldtebrake.github.io/drupal_mcp_apps/#views) | Choose 15 minutes, Easy and Main courses. OpenUI discovers the controls from Drupal and runs the approved View as you change them. |

The [sandbox](docs/sandbox.md) runs Drupal 11, Canvas and SQLite in your tab via WebAssembly (about 24 MB on first load). It combines the recorded Drupal AI Chatbot replies with the MCP App’s picker controls. Drupal checks access and renders the cards live. Use sample data only. Reload to discard local changes. No model or MCP server runs in the sandbox. [What downloads and what stays in memory](docs/sandbox.md#privacy-and-the-public-bundle).

The sandbox edits real unpublished Canvas pages through a small set of controls. We recorded the full Canvas editor on a separate Drupal site with the same recipes and 12-minute revision. [Try the full visual editor locally](examples/umami-site/README.md#drupal-studio-and-canvas) to choose a different recipe by title, switch a single block to Kitchen or arrange the page in Layers.

[![Native Drupal Canvas showing two OpenUI blocks with Kitchen selected for the first recipe.](docs/buildathon/Canvas-editor.png)](docs/buildathon/Canvas-editor.png)

**[Watch the original film (MP4, 24 MB)](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Buildathon.mp4)** for the original Drupal AI Chatbot and MCP App conversations · [17-second teaser](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Teaser.mp4) · [Transcript](docs/buildathon/Transcript.md) · [How the three operations work](docs/buildathon/README.md#the-three-operations) · [Verify the demo](#verify-the-demo)

[![Demo verification](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/verify.yml) · [Pages build and renderer checks](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml) · [Coverage and limits](https://git.drupalcode.org/project/openui/-/blob/0664f50e7a8709b70ef280e637740ff3fade648a/docs/coverage.md) · [Run the replay locally](#run-the-replay-locally) · [Run the MCP host locally](#try-it-on-a-live-drupal-site)

[![The same Umami recipe cards in Drupal AI Chatbot and an MCP App. The chatbot offers a follow-up and the app offers browsing controls.](docs/buildathon/OpenUI-card-comparison.png)](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Buildathon.mp4)

<details>
<summary><strong>Watch inline · Drupal AI Chatbot · 14 seconds</strong></summary>

![The Ask AI button sends Find a quicker main. The assistant replaces one card and leaves the soup in place.](docs/buildathon/chatbot.webp)

In this excerpt (00:42–00:56), `@ToAssistant` starts the next turn. The reply changes the named `main` statement. Drupal checks both recipes again.

</details>

<details>
<summary><strong>Watch inline · MCP App · 17 seconds</strong></summary>

![Next recipe cycles through mains while the soup stays in place. Show ingredients opens the corresponding lists.](docs/buildathon/picker.webp)

In this excerpt (01:24–01:40.8), `@Set` changes the selected main and toggles the ingredient fields. The heart comes from the Umami demo’s [shortlist behaviour](modules/openui_umami/ui/shortlist.js).

</details>

## Inside the original two-minute film

[OpenUI Lang](https://www.openui.com/docs/openui-lang) describes the layout and interactions. Drupal checks access, loads the content and renders the site’s own Twig templates and field formatters.

| In the film | What happens | Inspect it |
| --- | --- | --- |
| 00:13 | A site builder limits the components an assistant can use. The policy applies to prompts and previews. | [Component libraries](https://git.drupalcode.org/project/openui/-/blob/0664f50e7a8709b70ef280e637740ff3fade648a/docs/libraries.md) |
| 00:33 | The first Drupal card appears while the answer is streaming. | [Try the stream](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [First OpenUI Lang program](docs/buildathon/evidence/first.openui) |
| 00:38 | **Ask AI** sends the visible question into the same conversation with `@ToAssistant`. | [Recorded turns and browser events](docs/buildathon/evidence/recording.json) |
| 00:53 | The next turn replaces one named statement. OpenUI merges it, Drupal validates the full selection again and the soup stays mounted. | [One-line edit](docs/buildathon/evidence/edit.openui) · [Merge code](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/ui/patch.js) |
| 01:26 | `@Set` switches mains and toggles ingredients. Drupal renders the selection over MCP without another model turn. | [Runnable dinner picker](examples/umami-codex/browser/picker.mjs) |

[See the implementation walkthrough](docs/buildathon/README.md) for the uncut
recordings, model constraints, card display settings, captions and source links.

## Verify the demo

The [GitHub workflow](.github/workflows/verify.yml) runs on every push to
`main`. It loads the pinned Drupal renderer and collects preview requests
locally. A passing badge means the following checks succeeded.

| Evidence | What the check verifies |
| --- | --- |
| [Recorded chat](docs/buildathon/evidence/recording.json) | The renderer replays the OpenUI Lang statements and reproduces all four recorded preview requests in order. |
| [`@ToAssistant` button](docs/buildathon/evidence/first.openui) | Triggering the action twice delivers “Find a quicker main” to the host callback exactly once. |
| [One-line edit](docs/buildathon/evidence/edit.openui) | The main changes from node 3 to node 20. The soup remains node 4 in the same slot. |
| [`@Set` picker](examples/umami-codex/browser/picker.mjs) | Using sample recipes, the picker cycles through four mains and back, shows and hides matching ingredients and sends no chat message. |
| [Recording files](docs/buildathon/SHA256SUMS) | The film, source recordings and supporting files match the published checksums. |

The command-line replay runs without a Drupal server or model. The separate [sandbox workflow](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml) builds Drupal and [tests the picker](examples/sandbox/smoke.mjs) and [Studio](examples/sandbox/studio-smoke.mjs) in Chrome before publishing. It also [audits the final files](examples/sandbox/audit.php) and [runs the menu and Canvas steps offline](examples/sandbox/story-smoke.mjs). It compares the first four preview requests with the recording, then checks that browsing keeps the soup in place and restores the pasta’s heart and ingredients. To inspect the MCP exchange, [run the local host](#try-it-on-a-live-drupal-site).

### Run the replay locally

Use **Git, Node.js 22+ and npm** in a new directory. Clone the demo
(`drupal_mcp_apps`) and the renderer (`drupal_openui`) side by side.
These commands pin the updated renderer used by the sandbox. The verifier
checks the new bundle hash and compares its requests with the original
[recorded revision](https://git.drupalcode.org/project/openui/-/tree/00cedb603278e4078483b56a0f4c5031adf5a3d1).
After cloning, the check runs offline without installing dependencies or
setting up a Drupal database, model or API key.

```sh
git clone --depth 1 --branch main https://github.com/ronaldtebrake/drupal_mcp_apps.git
git clone --single-branch --branch 1.0.x https://git.drupalcode.org/project/openui.git drupal_openui
git -C drupal_openui checkout --detach 0664f50e7a8709b70ef280e637740ff3fade648a
cd drupal_mcp_apps
npm run verify
```

Look for **PASS @ToAssistant and incremental editing** and **PASS @Set fixture**.
[Read the verification script](docs/buildathon/evidence/verify.mjs) to inspect
the assertions. The picker uses sample IDs because the MCP recording shows
the tool result with its arguments collapsed.

### Check OpenUI 1.0 coverage

In `drupal_openui`, run `npm ci`, then `npm run conformance` for the engine and `npm run conformance:live` for the adapter. Both run the same 71 checks. Run `node --test tests/standard-library.test.mjs` to verify the 82 standard names, positional arguments and sample programs. Run `npm test` for the complete JavaScript suite. See the [Drupal kernel checks and scope](docs/compatibility.md#standard-library).

## Try it on a live Drupal site

Start with [both checkouts](#run-the-replay-locally) and run the commands below
from `drupal_mcp_apps`. You’ll need Bash, PHP 8.3+ with SQLite 3.45+, Composer 2,
npm and internet access. Pick a **new** site directory outside both clones.
Build the optional MCP viewer before installing the site.

```sh
export DO_NOT_TRACK=1
(cd ../drupal_openui && npm ci && npm run build:mcp)
bash examples/umami-site/judge.sh --picker ../openui-judge
```

Open [Dinner picker](http://127.0.0.1:8921/picker). The local host supplies
the OpenUI programs. A real Drupal 11 Umami site supplies the catalog,
cards, assets and permissions over MCP. This path makes no model calls.

1. **Dinner picker** · Favourite the pasta, show ingredients and press **Next recipe** four times. The soup stays in place. The heart returns with the pasta. **View Recipe** opens the Drupal page.
2. **Compare recipes** · Click **Ask AI**. The host displays the exact `ui/message` it receives. To get a new answer, use [Drupal AI Chatbot](docs/buildathon/README.md#install-on-drupal) or [connect an AI client](examples/umami-site/README.md#connect-an-ai-client).
3. **Swap a recipe** · Replace the pasta with quiche and bring it back. This sends named edits to the same MCP preview. In **Incremental rendering**, send the rest of a partial program to see a second card appear.

Press Ctrl+C to stop both local servers. Restart with
`bash ../openui-judge/judge.sh --picker`. [Setup and troubleshooting](examples/umami-site/README.md)
covers ports, the limited demo account and the separate streaming example.

## Install the renderer on your own site

You can install `drupal/openui` independently of this demo.
For Drupal 11.4+ with PHP 8.3+, install the development branch from the
[Drupal.org project](https://www.drupal.org/project/openui). Run these commands
from the Drupal site’s Composer root with Drush 13.7+ installed.

```sh
composer config repositories.openui vcs https://git.drupalcode.org/project/openui.git
composer require 'drupal/openui:1.0.x-dev'
vendor/bin/drush en openui -y
vendor/bin/drush openui:doctor
```

The [module guide](https://git.drupalcode.org/project/openui/-/blob/1.0.x/README.md)
covers permissions and optional integrations. Drupal AI Chatbot uses the
built-in HTTP renderer. The [MCP adapter](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md#mcp-adapter)
requires three upstream patches. The interactive MCP viewer has its own build step.

## Further reading

[How the browser sandbox works](docs/sandbox.md) · [Umami setup and tests](docs/openui.md) · [Streaming measurements](docs/coverage.md)

Code is [GPL-2.0-or-later](LICENSE.txt). [Third-party notices](THIRD_PARTY_NOTICES.md)
and [recording credits](docs/buildathon/README.md#credits) cover dependencies and media.
Recipe photos by Keith Jay via Drupal Umami, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
AI tools assisted with implementation, tests, documentation and narration.
