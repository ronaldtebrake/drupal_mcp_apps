# A Drupal recipe comparison in Codex

## Direct connection to Codex

Use [Drupal MCP Server](https://www.drupal.org/project/mcp_server) over
standard input and output to try cards inside a desktop conversation.
Codex starts Drush when it needs the connection. No proxy, model key or
browser test host is required. The site's demo account can only read the
content and fields allowed by Drupal.

Start from the root of `drupal_mcp_apps`, with the matching `drupal_openui`
checkout alongside it. Use a fresh directory outside either repository.
Build the optional generic viewer before provisioning the site so the
installer can copy the viewer and its notices together.

```sh
(cd ../drupal_openui && npm ci && npm run build:mcp)
bash examples/umami-site/create.sh ../openui-demo-site 8982 --mcp
site="$(cd ../openui-demo-site && pwd -P)"
codex mcp add drupal_umami -- "$(command -v php)" -d memory_limit=512M \
  "$site/vendor/drush/drush/drush.php" --root="$site/web" \
  --uri=http://127.0.0.1:8982 mcp:server umami_demo
```

This registers a user-level server in [Codex MCP settings](https://learn.chatgpt.com/docs/extend/mcp?surface=app).
Use a trusted local site. A Drush process has filesystem access to that site.
Restart the connection and check `/mcp` for `drupal_umami`. Open the same
conversation again if the desktop app needs a restart. Try asking

> Show the pasta bake and watercress soup from Drupal as two inline recipe
> cards. Add a button to show the ingredients and another to ask which
> takes less preparation time.

The agent reads `openui_umami_catalog` and calls
`tool_api__component_composer_open` with an OpenUI program. Drupal renders
the selected recipes. `@Set` asks Drupal for the other view. On hosts that
support text messages, `@ToAssistant` sends the exact question via
`ui/message`. The desktop host [defaults to the active chat](https://github.com/openai/mcp-extensions/blob/main/docs/spec.md#uimessage-extensions).
The client controls display, confirmation and submission. Only the links to
full Drupal pages need a running web server, started with `bash "$site/serve.sh"`.
Remove the local registration with `codex mcp remove drupal_umami`.

### Show incremental rendering in Codex

Ask for two cards with **Show ingredients** and a follow-up question. Select
the heart on one card, show the ingredients, then hide them again. The same
heart stays selected. The shortlist belongs only to this preview. It is
never sent as chat context or saved in Drupal.

Use `root = Page([cards, layout, toggle, ask])` and place the two cards in
the first columns component. Switch the second component between an empty
columns layout and the two ingredient fields. Drupal checks the complete
composition on each switch. With the same document shell, the viewer keeps
the first region mounted and replaces only the second. Changing libraries
or settings can require a fresh preview and reset the selection.

This interaction works when a host sends only the completed program. Partial
input during model generation depends on the host. The optional browser check
below can deliver partial input in two steps. Rebuild the viewer with
`npm run build:mcp` in the OpenUI checkout before provisioning the local site.

Choose **Ask AI** after Codex finishes the first turn. A busy host can queue
the question until the current turn ends.

### Pick dinner without another chat turn

> Keep watercress soup on the right. On the left, cycle through pasta bake,
> quiche, pizza and Thai green curry with a Next recipe button. Include a
> Show ingredients toggle that follows the selected recipe.

Start the local website with `bash "$site/serve.sh"` for **View Recipe**.
The MCP connection works without HTTP, but the web pages need the site running.

Heart the pasta and choose **Show ingredients**. Click **Next recipe** to see
the quiche and its ingredients. Choose **Hide ingredients** and keep browsing
until the pasta returns. The soup stays mounted. The toggle is available when
all five ingredient fields are readable.
The returning card gets its heart from the Umami shortlist in this preview.
The four mains are a mixed menu. The pizza includes ham and the curry lists
fish sauce.

The [picker program](browser/picker.mjs) uses readable catalog IDs and an
indexed list of layouts. Each click asks Drupal to render the selected pair.
There is no chat message or edit polling. To repeat the demo outside Codex,
open **Dinner picker** at `/picker` on the local host described below.
Expand **OpenUI input** to see the program.

### Change a recipe in the same viewer

With the editable MCP adapter and rebuilt viewer installed, try these three
requests in the same Codex chat, one at a time.

> Open an editable Drupal comparison of the pasta bake and watercress soup.
> Add Show ingredients. Name the first recipe leftCard and its ingredients leftItems.

Select the heart on the pasta bake, then show the ingredients.

> Swap the pasta bake for the Mediterranean quiche in that same preview.
> Update both the card and the ingredients. Keep the soup.

> Bring the pasta bake and its ingredients back in the same preview.

Codex reads `openui_umami_catalog` and opens the program with
`tool_api__component_composer_open` and `editable: true`. Each
`tool_api__component_composer_edit` stages two named replacements for
`leftCard` and `leftItems` against the last accepted revision, starting at
zero. The viewer calls `tool_api__component_composer_changes` to check and
acknowledge the patch. Wait for the first swap before asking for the next.
Automatic checks stop after a short time. Choose **Check for edits** in the
original viewer if needed. If the session expires, open a fresh comparison.

The heart belongs to the recipe and returns with it while this preview
document stays mounted. Reloading clears the shortlist. Nothing is saved on
the recipe or sent to the model when you click a heart.

### Optional browser check

After the same site setup, run the following in `drupal_mcp_apps`.

```sh
npm ci
node examples/umami-codex/browser/server.mjs ../openui-demo-site
```

Open the loopback address printed by the server. Compare cards and ingredient
fields, inspect the actual OpenUI program, or send a partial program and then
the complete one. This host displays the message receipt locally and makes
no model calls. The browser check stays available until Ctrl+C. Restart it
after a Drupal change and use its newly printed address.

The separate **Swap a recipe** page at `/edits` runs the same edit tools
without calling a model. Select the pasta heart, choose **Show ingredients**,
then click **Swap for quiche** and **Bring pasta back** outside the viewer.
The host uses recipe IDs from the site's catalog and waits for each viewer
acknowledgement before offering the next change. Use **Check for edits** if
automatic checks have stopped. The local host forgets editable sessions
after ten minutes. The regular comparison and `/partial` examples do not
enable editing.

## Separate browser demo with Codex CLI

The following walkthrough uses the Umami app and a browser link instead of
the direct desktop connection above.

Ask “Dinner for four in 25 minutes. Which dish takes less prep?” Codex reads
ten recipes through MCP, selects two and writes OpenUI Lang. The local MCP
Apps host opens the result in a browser. Drupal supplies the card view mode,
field formatters, images and original links through `openui_content`.
The recipe tools and the Umami app are part of this demo.

## Install on a disposable site

Use PHP 8.3+, Composer 2, SQLite 3.45+, Node.js 24 and a signed-in Codex CLI.
Keep `drupal_openui` beside `drupal_mcp_apps` for the Node host’s local imports.
From the root of `drupal_mcp_apps`, choose a **new** directory outside both
checkouts. These commands start a local Drupal site and a local MCP Apps host.

```sh
bash examples/umami-codex/install.sh ../openui-demo-site
bash ../openui-demo-site/judge.sh
```

The installer creates a Drupal 11.4.14 Umami site, adds the two demo adapters
under `web/modules/custom`, applies the three MCP dependency patches and
creates a limited demo account. Composer installs `drupal/openui` into
`web/modules/contrib` using the public Drupal Git repository. This fallback
works before the branch appears in Drupal's package feed.

```sh
composer config repositories.openui vcs https://git.drupalcode.org/project/openui.git
composer require 'drupal/openui:1.0.x-dev'
```

Those two commands describe the module install within a Drupal project.
The demo installer runs them for you. The servers bind to loopback.
Keep the generated site, its private directory and its logs off public servers.
Press Ctrl+C in the server terminal to stop both processes. Run the second
command again to restart. The install accepts optional Drupal and host ports
after the new directory, defaulting to 8982 and 8983.

## Ask Codex

In another terminal at the same repository root, run

```sh
bash examples/umami-codex/ask-codex.sh
```

This starts a [Codex CLI](https://developers.openai.com/codex/noninteractive/)
session with a read-only shell and two tools from the [local MCP endpoint](http://127.0.0.1:8983/mcp).
The prompt and demo tool results go to Codex. The launcher leaves global MCP
settings unchanged. Pass the host port as the first argument if you changed it.
The generated URL works once for ten minutes on this computer.

Open the link, then select **Replay source** to watch the program arrive
in chunks. Replay makes no new model call. **View recipe** opens the
canonical Drupal node. The [host homepage](http://127.0.0.1:8983/) starts
with a prewritten example.

To use the desktop app instead, add the Streamable HTTP URL
`http://127.0.0.1:8983/mcp` to [Codex MCP settings](https://developers.openai.com/codex/mcp/).
Use the request in [prompt.txt](prompt.txt) in a new conversation.
Remove the endpoint when you retire the local site.

## Reproduce the recording

[record.json](record.json) contains the captured program plus just the public
fields for its two selected recipes. On the stock site you can paste the
question and program into **Try OpenUI** and choose **Stream to MCP App**.
Recipe IDs may differ on other sites.

The first card in the recorded source replay rendered at 315 of 1,362 bytes.
A new model answer can differ. The [OpenUI Channels demo](../umami-channels/README.md)
uses this same selection to compile a local Slack Block Kit preview.
