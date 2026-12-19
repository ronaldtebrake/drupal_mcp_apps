# Send a reviewed collection to Canvas

Turn a [saved collection](../openui_drafts/README.md) into a new,
unpublished Canvas page. Each reference becomes a separate **OpenUI content
card** in the Canvas Layers panel. Editors can move a card, change its Drupal
view mode, choose another node by title, or add other Canvas components.

The starting order comes from the collection. After the handoff the page and
collection can be arranged independently. They still point at the same
content. For example, correcting a recipe in Drupal updates both places on
their next render, without another model call.

## Install

Use Drupal 11.4.8 or later in the 11.x series and Drupal Canvas 1.14.2 or
later in the 1.x series. From an existing site with OpenUI installed, put this module and [collection drafts](../openui_drafts/README.md)
in `web/modules/custom`. Enable the handoff and its dependencies.

```sh
composer require 'drupal/canvas:^1.14.2'
vendor/bin/drush en openui_drafts_canvas -y
vendor/bin/drush cr
```

1. Set up [collection drafts](../openui_drafts/README.md#install) and grant
   the editor the permissions described there.
2. Grant **Create Canvas Page** and **Edit Canvas Page** to editors who
   should have site-wide Canvas page access. Canvas page permissions apply
   across authors. Other Canvas editors can see the new draft. Publication
   remains a separate decision in Canvas.
3. In the [content bindings](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_content/README.md), allow the
   `card` or `teaser` view mode for each source bundle. Enable the matching
   displays in Drupal. The handoff prefers `card`. For example, set the following in `openui_content.settings` for
   an Umami site with both displays.

```yaml
bindings:
  - entity_type: node
    bundle: recipe
    view_modes: [card, teaser]
    fields: []
```

The [reusable Canvas adapter](https://git.drupalcode.org/project/openui/-/tree/1.0.x/modules/openui_canvas)
provides the block. Canvas discovers it as `block.openui_canvas_card`. Leave this
component enabled in the Canvas component library. No JavaScript build is
needed for this module.

## Upgrading

Sites that already used `openui_canvas` can keep their existing blocks, nodes
and field configuration. Move `openui_drafts` to this repository's copy and
enable `openui_drafts_canvas` for the collection action. The service ID
`openui_canvas.pages` remains an alias. Custom code using the original PHP
class should import `Drupal\openui_drafts_canvas\CollectionPages` instead.

## Try it

1. Save a dinner comparison as an unpublished collection. Select **Create
   Canvas page from saved collection** on the Drupal **Edit** form, or use
   the **Create Canvas page** tab on the **View** page.
   The same confirmation form is available at `/node/{node}/openui-canvas`.
2. Review the title and ordered items. Select **Create draft and open
   Canvas**. The editor opens on a new, unpublished `canvas_page` entity.
3. Open **Layers**. Drag the second card above the first. Select a card
   and change **View mode** or search **Content** for a different recipe.
   The other card keeps its settings. On Umami, enable the optional
   [recipe displays](../openui_recipe_modes/README.md) to switch a card
   to **Kitchen** and display its ingredients and directions.
4. Save changes through your normal Canvas editorial process. Edit a
   referenced recipe in Drupal and revisit the page to see the correction.

The handoff requires an authenticated owner with view and edit access to
the saved, unpublished collection. It accepts 1–20 distinct, published,
readable nodes. The form checks the stored revision, permissions and
display bindings again on submit. A changed selection requires review.
Every confirmation creates a new page.

The new page stores a title and an ordered component tree with UUIDs, node
IDs and display settings. Layout controls, model text, preview HTML and
interactive state stay out of the page. A normal Canvas page uses Drupal
node and field access, translation negotiation and display formatters for
the current reader. Readers do not need OpenUI preview permissions. Missing,
unpublished, inaccessible or disallowed nodes render no card.

## Embed the handoff

The trusted host may link to the form with
`Url::fromRoute('openui_canvas.create', ['node' => $collection->id()])`.
Keep the action outside the model preview. A host that handles its own
review and confirmation can use the same service.

```php
$pages = \Drupal::service('openui_drafts_canvas.pages');
$review = $pages->review($collection);
$digest = $pages::digest($review);
// Display the title and item labels as plain text. On explicit confirmation,
// reload the collection and supply the digest from the review.
$page = $pages->create($collection, $digest);
$edit_url = $page->toUrl('edit-form');
```

The service also supports a small embedded editor for hosts without the
Canvas application. `items($page)` returns the ordered `uuid` and `id`
pairs. `reorder($page, $orderedUuids, $expectedRevision)` accepts one
permutation of the existing component UUIDs. Use an integer revision ID.
It saves a new unpublished revision and preserves the component settings.
The embedded editor only handles flat, single-language card pages owned by
the current editor. Use the full Canvas editor for a changed revision,
pending Canvas auto-save, mixed components, nested layouts or translations.
These methods are PHP calls for trusted hosts. The module provides no
model tools or HTTP endpoints for arbitrary tree writes.

## Verification

Run the Drupal functional test with a working Drupal browser test environment
and Canvas installed in the test project.

```sh
vendor/bin/phpunit -c web/core/phpunit.xml.dist web/modules/custom/openui_drafts_canvas/tests/src/Functional/CollectionPagesTest.php
```

The test exercises the local task, owner checks, stale review protection,
editor redirect, reference order and revision checks. It also visits the
real Canvas page after a recipe is renamed and then unpublished.
