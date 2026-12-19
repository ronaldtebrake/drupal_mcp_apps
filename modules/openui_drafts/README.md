# OpenUI collection drafts

An editor can keep the selected cards from an OpenUI answer as a new,
unpublished Drupal node. In Umami, a dinner comparison becomes an ordered
list of references to the original recipes. Change a recipe later and the
collection shows the latest accessible version. The collection contains a
title and references. Preview HTML, model output, scripts, buttons, favourite
state and layout controls stay out of storage.

## Install

This example supplies a collection workflow for the demo. Install
[OpenUI for Drupal](https://www.drupal.org/project/openui) and place this
directory in `web/modules/custom/openui_drafts`. On sites already using
`openui_drafts`, move the code in the same deployment as the renderer update.
Keep one copy with the same machine name and run `vendor/bin/drush cr`.
Leave the module installed to preserve permissions, configuration and content.

1. Enable the optional module with `vendor/bin/drush en openui_drafts -y`.
2. Configure [OpenUI content bindings](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_content/README.md) for the
   source bundles and view modes. For example, expose the `card` view mode
   on published recipes to a dinner planner.
3. Give the editor role these permissions.

   - Access content
   - Use the OpenUI renderer (`use mcp apps composer`)
   - Render configured content through OpenUI (`render openui content`)
   - Review and create OpenUI collection drafts (`create openui drafts`)
   - `create openui_collection content`
   - `edit own openui_collection content`
   - `view own unpublished content`

The editor needs no administration, publication or access bypass permission.
The module installs the **OpenUI collection** content type with new revisions
enabled and the published checkbox off by default. Its **Collection items**
field is a standard editable node reference field. The display uses the site's
`card` view mode when available at installation, otherwise `teaser`. Configure
the display, allowed reference bundles, translation permissions and editorial
workflow using Drupal's normal tools. The module supplies optional language
settings for sites with Content Translation.

Uninstalling leaves collection nodes, fields and displays in place. Enabling
the module again keeps your display changes. Grant `create openui drafts` to
editors again after reinstalling. The installer checks Drupal's original
default configuration hashes for the `openui_collection` type and
`field_openui_items` storage and instance. It reports name conflicts if
these belong to another project or their original hashes are missing.

Collection owners can edit their own drafts using Drupal's node form.
Collection readers need access to the individual referenced nodes. Drupal
applies its normal field and display policies on the collection page. The
OpenUI library controls which previews can be handed off, independently of
what the site's normal node edit form and view modes expose.

## Reopen a saved selection

The collection owner can reopen a draft from a trusted host. Supply the
display and, if applicable, the assistant's library. Pass the returned
IDs to a new renderer session using that same display and library.

```php
$menu = \Drupal::service('openui_drafts.collection')->snapshot($collectionId, 'card');
$recipeIds = $menu['ids'];
```

The snapshot rereads the saved order and checks ownership, publication,
field access and display bindings. An unavailable item fails the whole
read. Render the title as plain text. After an edit, reopen the collection
and refresh any [Views query](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_views/README.md) to pick up the
change. The host initiates these reads.

Editors can also [create a Drupal Canvas page](../openui_drafts_canvas/README.md)
from a collection. The new page keeps the references and has its own layout.

## Add the review action to a host

After a successful final preview, link the editor to the Drupal Form API
review page. Use the same signed-in account that created the preview. Keep
the link outside the sandbox. Never expose a save operation as a model tool.

```php
$build['review'] = [
  '#type' => 'link',
  '#title' => $this->t('Create collection'),
  '#url' => \Drupal\Core\Url::fromRoute('openui_drafts.review', [
    'session_id' => $sessionId,
  ]),
  '#cache' => ['max-age' => 0],
];
```

The editor supplies a plain text title, checks the list of items and confirms
**Create unpublished draft**. Drupal opens the standard node edit form.
Opening the review page and previewing an answer leave site content unchanged.
The form works with the site's default OpenUI library.

A trusted custom host can inject `openui_drafts.collection` and use the same
two steps. Apply the host's authentication, permission and CSRF protections.
Choose the same library used to open the preview in trusted server code.
Omit the library argument when using the default.

```php
// Step 1. Show title and each item's title as plain text in the host.
$review = $drafts->review($sessionId, $title, $library);

// Step 2. Only after the editor confirms the reviewed list.
$node = $drafts->create($sessionId, $review['token'], $library);
```

The review response contains `title`, `items` (ordered `id` and `title` pairs)
and an opaque single-use `token`. Keep the token out of prompts, URLs and logs.
The service reads the latest rendered tree from the server session. It accepts
1–20 distinct published node cards in order, including nested columns. Repeated
cards contribute one reference, and formatted field details contribute none.
Other component types require a different editorial mapping.

Each confirmation expires after ten minutes. A different account, a replacement
review, another preview, a changed source revision or loss of access invalidates
the confirmation. On rejection show a fresh review. The collection always
starts unpublished. Any later publication is a separate editorial action.

## Test

Use the [Drupal test environment](https://git.drupalcode.org/project/openui/-/blob/1.0.x/CONTRIBUTING.md#php-tests) and run
`vendor/bin/phpunit -c web/core/phpunit.xml.dist web/modules/custom/openui_drafts/tests/src`.
The kernel tests exercise real references, access and stale confirmations.
The browser tests cover form review, draft creation, native revision editing,
reinstallation with existing collections and configuration name conflicts.
