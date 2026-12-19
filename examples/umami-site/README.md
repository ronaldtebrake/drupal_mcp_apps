# Run the Umami demos

[Try the dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/) to experience the
streamed reply, follow-up and browsing controls in one [browser sandbox](../../docs/sandbox.md).
The steps below run the actual MCP transport on your machine.

Use the [two checkouts from the verification steps](../../README.md#verify-the-demo).
Run commands from `drupal_mcp_apps`. The examples require Bash, PHP 8.3+
with SQLite 3.45+, Composer 2, Git, Node.js 22+, npm and internet access
for installation. Choose a **new directory** outside both checkouts.

## Drupal Studio and Canvas

The `--studio` installer copies reusable OpenUI integrations from the
renderer checkout. The sample application adds three modules under
`web/modules/custom` and registers [its own View](recipes-view.php).

| Companion module | Responsibility |
| --- | --- |
| [Recipe displays](../../modules/openui_recipe_modes/README.md) | Guest menu, kitchen, shopping checklist and print view modes |
| [Collection drafts](../../modules/openui_drafts/README.md) | Review a selection and store ordered references in an unpublished node |
| [Canvas handoff](../../modules/openui_drafts_canvas/README.md) | Create a page from that collection and edit the example's card layout |

These modules are only included in the Studio profile. The HTTP and MCP
examples keep their smaller module sets.

Use this profile for the native Drupal editing workflow. From
`drupal_mcp_apps`, create a fresh site and start its local server.

```sh
bash examples/umami-site/create.sh ../openui-studio 8938 --studio
bash ../openui-studio/serve.sh
```

In another terminal, run `bash ../openui-studio/login.sh demo`. The site
opens the recipes page with the example stream in the Ask Umami block.

1. Once both cards have rendered, select **Save as draft**, enter a title
   and review the collection. Confirm **Create unpublished draft**.
2. On the edit form choose **Create Canvas page from saved collection**.
   Save any reference changes first. Review the items, then choose
   **Create draft and open Canvas**.
3. In **Layers**, move a block or change its content by title. Try the
   **Kitchen** view mode on just one block. The Canvas page and original
   collection keep independent layouts.

This profile adds Drupal Canvas 1.14.2, OpenUI Canvas, a demo View,
collection drafts and the four recipe displays. The disposable editor
can create and edit Canvas pages site-wide. Only enable this profile on
a fresh local test site. Running the default installer leaves these extra
dependencies and permissions out.

To check the workflow from `examples/sandbox`, install the browser test
dependencies with `npm ci`, then run
`node site-smoke.mjs ../../../openui-studio` against the running demo.
This creates an unpublished collection and page using the demo account.

## Dinner picker and interactive viewer

```sh
export DO_NOT_TRACK=1
(cd ../drupal_openui && npm ci && npm run build:mcp)
bash examples/umami-site/judge.sh --picker ../openui-judge
```

The installer snapshots the module checkout as a local Composer package
at `1.0.x-dev`. Build the optional viewer first so the snapshot includes
the viewer and its notices. The installer uses Drupal 11.4.15’s stock
`demo_umami` profile and a limited account. The module’s
[MCP setup script](https://git.drupalcode.org/project/openui/-/blob/1.0.x/patches/configure.php)
configures Drupal MCP Server, the PHP SDK, the tool bridge and their reviewed
patches. The installer checks authenticated MCP discovery and rendering.
The [browser host](../umami-codex/browser/server.mjs) then uses Drupal MCP
Server over standard input and output to load the actual viewer and recipes.

| Open in the local host | What to check |
| --- | --- |
| [Dinner picker](http://127.0.0.1:8921/picker) | Favourite the first card, show ingredients and cycle through four mains. The soup stays visible. Check that the ingredients match and the heart returns with the pasta. The host message count stays at zero. |
| [Compare recipes](http://127.0.0.1:8921/) | Click **Ask AI**. Check the exact follow-up receipt and one host message. This host acknowledges the request locally. |
| [Swap a recipe](http://127.0.0.1:8921/edits) | Mark the heart, show the ingredients, swap for quiche and bring pasta back. These controls send named replacements through Drupal’s MCP edit tools. If automatic checks stop, use **Check for edits**. |
| [Incremental rendering](http://127.0.0.1:8921/partial) | Inspect the incomplete input. Select **Send complete input** to see a second card arrive in the preview. The host controls the timing. |

Open **OpenUI input** below the viewer to inspect the source. These examples
call a real Drupal site using programs assembled from its readable catalog.
The local host makes no model calls. The [recorded Drupal AI Chatbot](../../docs/buildathon/README.md#drupal-ai-chatbot)
used a model and a separate installation.

**Stop** both servers with Ctrl+C. **Restart** with
`bash ../openui-judge/judge.sh --picker`. To change the ports, append two
available port numbers to the installer, for example `8934 8935`. Keep both
checkouts in place. The installer refuses to overwrite an existing site.
If a port is busy, choose another pair. If you rebuild the viewer, create
a new site to copy the changes. Logs and credentials are under the generated
site’s `private/` directory, outside the web root. Keep the site on loopback.
Never publish or commit that directory.

## Connect an AI client

For a conversation with your own model, use a local AI client with MCP Apps
support. Keep Drupal running for **View Recipe** links. Configure a standard
input/output server using absolute paths and the Drupal port from the installer.
The example below prints the command and arguments to enter in the client.

```sh
site="$(cd ../openui-judge && pwd -P)"
printf '%s\n' "$(command -v php)" -d memory_limit=512M \
  "$site/vendor/drush/drush/drush.php" --root="$site/web" \
  --uri=http://127.0.0.1:8920 mcp:server umami_demo
```

The first line is the executable. Each following line is a separate argument.
Only connect a trusted installation. The local process can access site files.
The client can read `openui_umami_catalog` and call
`tool_api__component_composer_open`. Try the question from the recording.

> I'm making watercress soup for starters tonight. I was thinking of a pasta bake for the main, but I'm open to other ideas. Can you show me four options I can browse through, check the ingredients and favourite the ones I like? Keep the soup alongside so I can see how they pair.

The client supplies the model, so results vary. To try `@ToAssistant`, ask for
a button to compare preparation times. Continuing the conversation requires
a client that accepts text via `ui/message`. The client controls confirmation
and submission. [See a desktop setup example](../umami-codex/README.md#direct-connection-to-codex).

## Separate streaming comparison

This example uses the standalone Umami app and a different local host. Stop
the picker first, then run `bash ../openui-judge/judge.sh` without `--picker`.
To install just this version in a fresh directory, use

```sh
bash examples/umami-site/judge.sh /tmp/openui-judge
```

1. Open [the local app](http://127.0.0.1:8921/). The opening answer is prewritten.
2. Select **Try OpenUI**, pick two recipes and **Stream to MCP App**. Edit
   the source or swap `firstCard` and `secondCard` in the slot lists. The
   original Drupal cards, field badges and links come from the running site.
   With the default comparison, select **Show cards only** and **Compare timings**
   to try the OpenUI state switch.
3. For an agent-written answer, choose **Connect agent**. Add
   `http://127.0.0.1:8921/mcp` as Streamable HTTP in a local MCP client and
   copy the request. The client supplies its own model. A remote connector
   cannot reach this loopback address.

To stream a fresh answer on this machine, see [live local generation](../mcp-umami-host/README.md#live-local-generation).
See the [one-minute walkthrough](../../docs/showcase.md) and
[agent protocol test](../mcp-umami-host/README.md). To see the same renderer
on the signed-in Drupal page of the separate install, run `bash /tmp/openui-judge/login.sh demo`.

**Stop** both servers with Ctrl+C. **Restart** with `bash /tmp/openui-judge/judge.sh`.
Keep both checkouts available for the Node host. For different ports,
append the Drupal and host ports to the installer, e.g. `8934 8935`.

The installer copies the renderer and content bindings into `packages/openui`.
MCP sites also include the generic `openui_mcp` adapter in that package.
Only the demo modules go into `web/modules/custom`. These are `openui_umami`
and, for MCP sites, `openui_umami_mcp` with its committed browser bundle.
Create a fresh site to pick up changes to modules or bundles.

The local servers bind to loopback. Keep the site private. Credentials and
logs live under `private/` outside the web root. Never commit or share the
generated directory. `bash /tmp/openui-judge/verify.sh` checks the Drupal setup.

## Website only

Skip MCP and Node by creating a separate HTTP-only site.

```sh
bash examples/umami-site/create.sh /tmp/openui-umami-demo 8920
bash /tmp/openui-umami-demo/serve.sh
# In a second terminal
bash /tmp/openui-umami-demo/login.sh demo
```

On **Recipes**, use **Replay stream**, **Compare recipes** and **Just the timings**.
The [optional Drupal AI setup](../../modules/openui_umami/README.md) enables
**Ask your own** on the website. Use `bash login.sh admin` from the site
directory for configuration.

To verify **real** generation after configuring a provider, install the Node.js
dependencies with `npm ci` in `drupal_mcp_apps` and run the live check there.

```sh
node examples/umami-site/verify-live.mjs --live \
  --credentials /tmp/openui-umami-demo/private/demo-credentials.json
```

The check makes two model requests for discovery and comparison. It rejects
an unconfigured or deterministic fixture provider before generation and reports
native rendering, source progress, assets, and recipe navigation. A fixture run
is never live-model evidence.
