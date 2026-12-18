# OpenUI for Drupal — A native OpenUI Lang renderer for Drupal

Render streaming, interactive AI responses using Drupal’s existing Single Directory Components, Twig templates, view modes and access controls. The same renderer powers Drupal AI Chatbot and MCP Apps.

> [!IMPORTANT]
> **The renderer lives in a separate repository.** Visit [`drupal/openui` on Drupal.org](https://www.drupal.org/project/openui) or [browse the renderer source on Drupal Git](https://git.drupalcode.org/project/openui/-/tree/1.0.x).
>
> **This GitHub repository is the demo.** It uses `drupal/openui` to render Umami recipe cards and includes the recordings, a local MCP Apps host and verification tools.

## Quick start for judges

[**Try Meal planner**](https://ronaldtebrake.github.io/drupal_mcp_apps/#live) · [**Edit the buildathon examples**](https://ronaldtebrake.github.io/drupal_mcp_apps/#compatibility) · [Evidence by scoring criterion](docs/compatibility.md) · [Renderer source](https://git.drupalcode.org/project/openui/-/tree/1.0.x)

**All 14 common OpenUI calls in one Drupal example.** Open **Meal planner** and select **Next pair**. The recipes change without another query. Choose **Up to 5 minutes** to run Drupal Views again. Check the two results in **Recipes**, then review the dishes. Confirm a local draft to switch view modes or create an unpublished Canvas page.

**33 of 33 installed Drupal components** passed a sample render. The [live renderer](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md) passes all 71 checks in the pinned OpenUI 1.0 suite. Drupal rendered all 55 programs with displayable roots. In **Compatibility**, edit the card or numbered list to test the four recommended families.

[**Watch the two-minute walkthrough**](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Extended.mp4) · [**Try it in your browser**](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [One-minute cut](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Showcase.mp4) · [Chapters and captions](docs/buildathon/Showcase.md)

OpenUI for Drupal renders AI replies with your site’s own components. For the demo, we connected Drupal AI Chatbot to recipes on Umami, Drupal’s sample food magazine. Follow one answer from two Twig-rendered recipe cards to an editable page in Drupal Canvas.

[![Watch the two-minute walkthrough. The guest menu shows garlic mushrooms on toast and watercress soup.](docs/buildathon/OpenUI-for-Drupal-Extended.jpg)](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Extended.mp4)

The browser demo needs no installation, account or API key. **Watch 2 min** opens the captioned walkthrough without losing your place.

1. Favourite the soup. Choose **Find a quicker main**. A [one-line edit](docs/buildathon/evidence/edit.openui) replaces the pasta with garlic mushrooms on toast. The soup keeps its heart.
2. Choose **Review these recipes**. Try **Español** and **Restricted**, then return to **English**. Select **Save as draft**, **Review recipes** and **Create draft**.
3. Switch through the four view modes. Return to **Guest menu** and choose **Edit a recipe**. Change prep time from 3 to 12 minutes and save. Both dishes stay on the menu. The toast leaves the 10-minute View.
4. Choose **15 min** beside the menu. The toast qualifies again. Select **Create Canvas page**, set the toast to **Kitchen** and move it below the soup. You should still see 12 minutes.

Open **Inspect OpenUI Lang** for the source, preview request count, first-card timing, live picker state and DOM changes. **Replay from start** runs the same sequence again.

### Change the answer without another model call

| Try it | What to check |
| --- | --- |
| [Review](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) | Choose **Find a quicker main**. Compact component calls reduce the first program from 406 to 170 UTF-8 bytes and the edit from 111 to 23. Expand the comparison to see the full program. |
| **Edit in Drupal** | Rename the soup and save an English revision. The card updates. The OpenUI still says `soup = RecipeCard("4")`. |
| **Español** and **Restricted** | Drupal serves the existing Spanish translation. A different demo account receives a permission denial and no preview HTML. |
| **English** → **Save as draft** | Review the names and create an unpublished collection. Drupal reads the saved references and opens your menu. |
| **Edit a recipe** | Change the mushroom toast from 3 to 12 minutes of prep. It stays on your menu and drops out of the 10-minute View. The menu revision and OpenUI stay the same. |
| **Guest menu**, **Kitchen**, **Shopping list** and **Print layout** | Four native Drupal displays use the same recipe references. Try ticking the ingredients or printing a sheet. |
| **Create Canvas page** | Choose a view mode for one block and move it. Each Canvas revision stores the order and display choices. The original collection keeps its order. |
| [Drupal Views](https://ronaldtebrake.github.io/drupal_mcp_apps/#views) | Choose 15 minutes, Easy and Main courses. OpenUI discovers the controls from Drupal and runs the approved View as you change them. |

The [sandbox](docs/sandbox.md) runs Drupal 11, Canvas and SQLite in your tab via WebAssembly (about 24 MB on first load). It combines the recorded Drupal AI Chatbot replies with the MCP App’s picker controls. Drupal checks access and renders the cards live. Use sample data only. Reload to discard local changes. No model or MCP server runs in the sandbox. [What downloads and what stays in memory](docs/sandbox.md#privacy-and-the-public-bundle).

The sandbox edits real unpublished Canvas pages through a small set of controls. [Try the full visual editor locally](examples/umami-site/README.md#drupal-studio-and-canvas) to choose a different recipe by title, switch a single block to Kitchen or arrange the page in Layers.

[![Native Drupal Canvas showing two OpenUI blocks with Kitchen selected for the first recipe.](docs/buildathon/Canvas-editor.png)](docs/buildathon/Canvas-editor.png)

**[Watch the original film (MP4, 24 MB)](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Buildathon.mp4)** for the original Drupal AI Chatbot and MCP App conversations · [17-second teaser](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Teaser.mp4) · [Transcript](docs/buildathon/Transcript.md) · [How the three operations work](docs/buildathon/README.md#the-three-operations) · [Verify the demo](#verify-the-demo)

[![Demo verification](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/verify.yml) · [Renderer pipelines](https://git.drupalcode.org/project/openui/-/pipelines) · [Coverage and limits](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md) · [Run the replay locally](#run-the-replay-locally) · [Run the MCP host locally](#try-it-on-a-live-drupal-site)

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
| 00:13 | A site builder limits the components an assistant can use. The policy applies to prompts and previews. | [Component libraries](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/libraries.md) |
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
git clone https://github.com/ronaldtebrake/drupal_mcp_apps.git
git clone --branch 1.0.x --single-branch https://git.drupalcode.org/project/openui.git drupal_openui
git -C drupal_openui checkout --detach 26734e0c3071b655b639a36ecabe2912de4c8e67
cd drupal_mcp_apps
npm run verify
```

Look for **PASS @ToAssistant and incremental editing** and **PASS @Set fixture**.
[Read the verification script](docs/buildathon/evidence/verify.mjs) to inspect
the assertions. The picker uses sample IDs because the MCP recording shows
the tool result with its arguments collapsed.

### Check OpenUI 1.0 coverage

In `drupal_openui`, run `npm ci`, then `npm run conformance` for the
59 program and validation cases and 12 interaction scenarios in the
pinned upstream suite. These run against the language engine. Run
`npm test` for the wider suite, including the ten fixture adaptations
that exercise Drupal-specific paths. The [coverage guide](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md)
lists the supported Drupal components and actions.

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
