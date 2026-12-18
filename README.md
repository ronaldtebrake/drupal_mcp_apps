# OpenUI for Drupal — A native OpenUI Lang renderer for Drupal

Render streaming, interactive AI responses using Drupal’s existing Single Directory Components, Twig templates, view modes and access controls. The same renderer powers Drupal AI Chatbot and MCP Apps.

> [!IMPORTANT]
> **The renderer lives in a separate repository.** Visit [`drupal/openui` on Drupal.org](https://www.drupal.org/project/openui) or [browse the renderer source on Drupal Git](https://git.drupalcode.org/project/openui/-/tree/1.0.x).
>
> **This GitHub repository is the demo.** It uses `drupal/openui` to render Umami recipe cards and includes the recordings, a local MCP Apps host and verification tools.

## Quick start for judges

[**Start with the streaming reply**](https://ronaldtebrake.github.io/drupal_mcp_apps/#stream). No installation, account or API key required.

1. **Streaming**. Favourite the pasta while the soup’s OpenUI Lang statement is arriving. **Pause stream** lets you inspect the incomplete program. Resume to see the soup appear alongside the same pasta card.
2. **`@ToAssistant`**. Once both cards appear, favourite the soup and click **Find a quicker main**. The button sends that exact question to the local replay. You can also [jump straight to the follow-up](https://ronaldtebrake.github.io/drupal_mcp_apps/#follow-up).
3. **Incremental editing**. The recorded reply replaces the 25-minute pasta bake with 10-minute garlic mushrooms on toast. The soup keeps its heart. Open **Inspect OpenUI Lang** to compare the [one-line edit](docs/buildathon/evidence/edit.openui) with the merged program.
4. **[`@Set` · Browse mains](https://ronaldtebrake.github.io/drupal_mcp_apps/)**. Choose **Show ingredients**, then click **Next recipe** four times. The ingredients follow each main without another conversation turn.

The [sandbox](docs/sandbox.md) runs Drupal 11 and SQLite in your tab via WebAssembly (about 21 MB on first load). The OpenUI actions, merge, access checks and Twig rendering run as you click. The chat replies come from the film, with the stream slowed down for inspection. There is no live model or MCP connection in the sandbox.

**[Watch the two-minute demo (MP4, 24 MB)](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Buildathon.mp4)** for the original Drupal AI Chatbot and MCP App conversations · [17-second teaser](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Teaser.mp4) · [Transcript](docs/buildathon/Transcript.md) · [How the three operations work](docs/buildathon/README.md#the-three-operations) · [Verify the demo](#verify-the-demo)

[![Demo verification](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/verify.yml/badge.svg?branch=main)](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/verify.yml) · [Drupal CI for the pinned renderer](https://git.drupalcode.org/project/openui/-/pipelines/1101929) · [Run the replay locally](#run-the-replay-locally) · [Run the MCP host locally](#try-it-on-a-live-drupal-site)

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

## What to look for

[OpenUI Lang](https://www.openui.com/docs/openui-lang) describes the layout and interactions. Drupal checks access, loads the content and renders the site’s own Twig templates and field formatters.

| In the film | What happens | Inspect it |
| --- | --- | --- |
| 00:13 | A site builder limits the components an assistant can use. The policy applies to prompts and previews. | [Component libraries](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/libraries.md) |
| 00:33 | The first Drupal card appears while the answer is streaming. | [Try the stream](https://ronaldtebrake.github.io/drupal_mcp_apps/#stream) · [First OpenUI Lang program](docs/buildathon/evidence/first.openui) |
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

The command-line replay runs without a Drupal server or model. The separate [sandbox workflow](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml) builds Drupal and [tests the sandbox in Chrome](examples/sandbox/smoke.mjs) before publishing. It compares the browser’s four preview requests with the recording and checks that the pasta stays mounted during streaming and the soup stays mounted during the edit. To inspect the MCP exchange, [run the local host](#try-it-on-a-live-drupal-site).

### Run the replay locally

Use **Git, Node.js 22+ and npm** in a new directory. Clone the demo
(`drupal_mcp_apps`) and the renderer (`drupal_openui`) side by side.
The commands below pin the renderer to a commit with the same bundle as
the [recorded revision](https://git.drupalcode.org/project/openui/-/tree/00cedb603278e4078483b56a0f4c5031adf5a3d1).
After cloning, the check runs offline without installing dependencies or
setting up a Drupal database, model or API key.

```sh
git clone https://github.com/ronaldtebrake/drupal_mcp_apps.git
git clone --branch 1.0.x --single-branch https://git.drupalcode.org/project/openui.git drupal_openui
git -C drupal_openui checkout --detach a54bdb9ccfb226e2353e2b91dae490b4913e8069
cd drupal_mcp_apps
npm run verify
```

Look for **PASS @ToAssistant and incremental editing** and **PASS @Set fixture**.
[Read the verification script](docs/buildathon/evidence/verify.mjs) to inspect
the assertions. The picker uses sample IDs because the MCP recording shows
the tool result with its arguments collapsed.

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
