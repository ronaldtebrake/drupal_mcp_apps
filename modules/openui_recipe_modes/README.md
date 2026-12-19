# Umami recipe displays

The same recipe ID can serve guests, cooks and shoppers. Each display uses
the current accessible translation and the field formatters configured in
Drupal. An editor can change a recipe or its display and refresh the same
OpenUI program.

| Drupal view mode | Included in the initial display |
| --- | --- |
| `openui_guest` | Responsive Umami photo, summary, preparation and cooking times, difficulty |
| `openui_kitchen` | Times, servings, tickable ingredients and formatted directions |
| `openui_shopping` | Servings and a checklist grouped by recipe |
| `openui_print` | Compact monochrome recipe sheet with times, servings, ingredients and directions |

## Install on Umami

Run these commands from the Composer project root on a site using the
Drupal **Demo Umami** profile. Adjust the script path for your web root.

```sh
vendor/bin/drush en openui_recipe_modes -y
vendor/bin/drush php:script web/modules/custom/openui_recipe_modes/examples/enable.php
```

Enabling the module adds four node view modes. Drupal installs the matching
recipe display configuration only when the Umami fields are present.
The [opt-in script](examples/enable.php) checks all four displays and adds
the missing **entity** bindings. It preserves existing field permissions.
To expose a subset, skip the script and configure just those view modes
in [OpenUI content bindings](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_content/README.md) instead.

Give the intended role the renderer and content binding permissions.
If the assistant uses a component library, include `openui_content:entity`.
The host must also allow the chosen mode. For example, render a readable
recipe using its actual node ID.

```text
root = Page([soup])
soup = DrupalComponent("openui_content:entity", {"entity_type":"node","entity_id":"4","view_mode":"openui_kitchen"}, {})
```

Use the recipe content type's **Manage display** page to change the fields
and formatters. Try hiding the summary in Guest menu and rendering the
same program in `openui_guest` again. The template places the image, title,
summary and recipe facts above the remaining fields. A disabled recipe
display causes a preview error so Drupal cannot silently substitute its
default display. Uninstalling removes the four module-owned modes and
their recipe bindings.

The **Checklist** formatter uses a labelled native checkbox for each text
item. Ticks stay in the rendered document and can reset when the display
is replaced. Each dish retains its original quantities and serving size.
Umami stores free-form ingredient descriptions, so the display keeps lines
from different recipes separate. Printing is controlled by the host page.
