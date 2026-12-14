# Ask Umami

Add the **Ask this site** block to Umami’s recipe listing. Both the example
and Drupal AI use the [content binding](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_content/README.md) to render
the installed theme’s recipe cards, images, field badges and canonical links.

Start with the [local installer](../../examples/umami-site/README.md), or use
an existing Umami site with [both projects available](../../docs/openui.md#use-an-existing-site).

1. Enable `openui_umami` with `vendor/bin/drush en openui_umami -y`.
2. Grant the intended authenticated role `use mcp apps composer`,
   `render openui content` and `generate openui umami`.
3. Place **Ask this site** in Umami’s Content region at `/admin/structure/block`.
   Set page visibility to `/recipes`, before the main content block.

## Try it without a model

Open **Recipes**. The prewritten example selects the two quickest published
main courses serving four in at most 30 minutes. **Replay stream** feeds
OpenUI declarations to the real parser. **Compare recipes** adds native fields.
**Just the timings** edits one layout declaration, keeping the same recipe IDs.
The example is unavailable if fewer than two accessible recipes qualify.

## Optional Drupal AI

[MCP agents](../openui_umami_mcp/README.md) use their own model. For a
website visitor to ask a new question directly, install Drupal AI with
`composer require 'drupal/ai:^1.5'`, install a chat provider and enable
both modules. Run `vendor/bin/drush cr`. Select a default **Chat** model at
`/admin/config/ai/settings`. Choose **Ask your own** and submit a question.
The chat provider receives the question and a bounded catalog of up to 24
accessible recipes. Credentials stay in Drupal. No OpenUI Gateway key is needed.

Drupal rechecks publication and access on each preview. The model selects IDs
and arranges approved components. Recipe facts come from Drupal. If more than
two cards appear, comparison uses the first two. Going back to the cards
reuses the previous composition without another provider call.

The [optional MCP adapter](../openui_umami_mcp/README.md) uses the same services.
The module doesn't publish content. Replacing a preview can reset in-frame
state, so follow links after generation finishes.
