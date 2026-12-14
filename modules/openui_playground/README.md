# OpenUI component playground

Enable `openui_playground` on a development site with `drupal/openui` installed.
Enable `openui_examples` for the editable team snapshot and its nested slots.
Sign in with the **Use the OpenUI renderer** permission and visit
`/admin/content/openui/playground`. Append `?theme=THEME_MACHINE_NAME` to
preview an installed theme. No model, MCP server or chatbot is required.

1. Open **Gallery**. Search installed Drupal Single Directory Components by
   name, ID, description, prop or slot. Filter by provider when available.
   Expand the counts to see prop types, required fields and named slots.
   Unsupported components show the reason from Drupal.
2. **Preview** replaces the composition with one component. **Append** adds
   it at the end. The gallery first uses a matching component from the site
   example, then declared prop examples, defaults and enum values. Supply
   missing values in the inspector. Use **OpenUI source** for nested slots
   and structured props. **Restore example** restores the site example.
3. Switch between **Desktop** and **Mobile**. The gallery requests a preview
   only when you choose a component. Drupal validates the composition and
   renders Twig templates and attached assets in the sandboxed preview.
   With the example enabled, click **Highlight** on a metric, then edit the
   second panel's title. The first panel keeps its state when Drupal can
   update individual regions. A change to the document shell or an older
   backend triggers a full preview reload.
4. **Replay stream** simulates cumulative chunks of the current OpenUI
   program. **Saved replays** lets you name, load, replay or delete up to
   eight programs. Loading or replaying runs the source through the current
   parser and Drupal renderer. No Drupal content is saved.

Saved replays use browser session storage scoped to this tab, renderer
endpoint, account and theme. They survive a reload. Only the name and source
are kept. Source includes prop values and is readable by other same-origin
scripts. Avoid sensitive data and delete replays before sharing a browser.

From the companion repository root, run
`node --test modules/openui_playground/tests/gallery.test.mjs` to check the
gallery and replay helpers. Run the module's `PlaygroundAccessTest` with
Drupal's functional test setup to verify permissions and catalog delivery.

To rebuild, use a sibling `drupal_openui` checkout that exports
`createPreviewFrame` from `@drupal/openui/renderer`. Run `npm ci` in the
companion repository after updating that local dependency. The bundled
playground can still preview older Drupal installations without region
markup.
