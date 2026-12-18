# Renderer compatibility

[**Try Meal planner**](https://ronaldtebrake.github.io/drupal_mcp_apps/#live) · [**Edit the card and list**](https://ronaldtebrake.github.io/drupal_mcp_apps/#compatibility) · [Watch the walkthrough](buildathon/Showcase.md) · [Install the renderer](https://git.drupalcode.org/project/openui/-/blob/1.0.x/README.md#install-this-checkout)

**33 of 33 installed Drupal components rendered a sample successfully.** This measures the Drupal 11.4.15 Umami installation used for this demo. OpenUI lets each renderer define its own library. The [Renderer rubric](https://www.burnthechat.com/leaderboard/) gives equal weight to the three criteria below.

| Criterion | Try it | What to look for |
| --- | --- | --- |
| OpenUI Lang coverage | In **Meal planner**, try **Next pair**, then choose **Up to 5 minutes**. Switch from **Prep time** to **Recipes**. | The pair changes without a new query. The filter reruns Drupal Views, taking the result from four recipes to two. The tabs share the same rows. **See OpenUI source** shows the program. |
| Streaming | [Open Dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/#dinner). Pause on the first card. Resume, favourite the soup and ask for a quicker main. | The first card arrives before the full answer. A one-line edit swaps the main. The soup keeps its heart. **Inspect OpenUI Lang** shows the source, timing, requests and DOM changes. |
| Native code and ease of use | [Review](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) the same recipes in Spanish and as a restricted reader. Try [Views](https://ronaldtebrake.github.io/drupal_mcp_apps/#views) or follow the [Canvas steps](../README.md#quick-start-for-judges). | The same references produce different Drupal output according to account, language, display and revision. [The integration example](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_elements/README.md) shows the browser API. |

## One program, 14 common calls

The [planner program](../examples/sandbox/planner.js) uses all 14 names in the [OpenUI syntax guide’s common signatures](https://www.openui.com/docs/openui-lang/syntax). The [browser test](../examples/sandbox/live-smoke.mjs) verifies the native outputs offline. The planner is a fixed example. The dinner picker replays a recorded conversation.

| OpenUI calls | What Drupal does |
| --- | --- |
| `Stack`, `Card`, `TextContent` | Twig renders the form container and the suggested pair as statements arrive. |
| `Form`, `FormControl`, `Input`, `Select` | Drupal renders labels and form elements. Clear the menu name and press **Review two dishes** to see a validation error. |
| `Button`, `Buttons` | `@Set` cycles the pair. `@Reset` restores the defaults. `@Run` asks Drupal to review the selected references. A separate click confirms the draft. |
| `Tabs`, `TabItem`, `Table`, `Col`, `BarChart` | A Drupal behavior handles keyboard navigation. The View supplies both the table and the chart, including its expandable data table. |

The default [live library](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/live-library.js) adds `CardHeader`, `ListBlock`, `ListItem`, `Stat`, `SelectItem` and `Series`. [The mapping test](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/project.test.mjs) exercises all **20 calls** in one program. `Buttons` reuses Stack, while `Col`, `SelectItem` and `Series` supply data. This yields **16 distinct Drupal components**.

## Which Drupal components work?

The [build check](../examples/sandbox/catalog-check.php) compares the discovered catalog with these fixtures. For every ID it validates props and slots, renders through Drupal as the limited demo reader and checks the HTML for the correct component or native output and sample content. The build fails if an ID is missing, a new ID lacks a fixture or the expected output changes.

| Provider | Rendered | Installed IDs |
| --- | ---: | --- |
| OpenUI Elements | 16/16 | `stack`, `card`, `card-header`, `text-content`, `stat`, `list-block`, `list-item`, `button`, `form`, `form-control`, `input`, `select`, `tabs`, `tab-item`, `table`, `bar-chart` |
| OpenUI Content | 3/3 | `columns`, `entity`, `field` |
| Umami | 9/9 | `badge`, `banner`, `branding`, `card`, `disclaimer`, `footer-block`, `header`, `read-more`, `title` |
| Navigation | 4/4 | `badge`, `message`, `title`, `toolbar-button` |
| Canvas | 1/1 | `image` |

This is one representative configuration per component. For example, the Umami banner check uses the image slot. Its declared `content` slot and the template’s `banner_content` block have different names. The Canvas image check is separate from the [editorial workflow](../examples/sandbox/story-smoke.mjs), which creates a real unpublished Canvas page, changes a block’s view mode and reorders the blocks.

The public sandbox restricts direct calls to **three libraries**. The planner has 16 elements, the editable samples have eight of those same elements and recipe previews use three content components. The recipe output also contains Umami’s card, title, badge and read-more components. Those four are already in the table. On another site, run `vendor/bin/drush openui:doctor` for compatible schema counts by provider or `vendor/bin/drush openui:catalog` for individual results.

## What the language tests establish

- **Four component families.** The [buildathon example](https://www.burnthechat.com/leaderboard/) uses `Card`, `CardHeader`, `Stat` and `Button`. The statistic “188” is sample data. The second example uses `Stack`, `TextContent`, `ListBlock` and `ListItem`. Drupal renders the actual Twig templates. The [browser test](../examples/sandbox/coverage-smoke.mjs) verifies four successive card previews, a local button click, a list, an edited card and invalid inputs.
- **Eight expression forms.** The [Page parser tests](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/coverage.test.mjs) cover the [syntax reference](https://www.openui.com/docs/openui-lang/syntax) forms for calls, strings, numbers, booleans, null, arrays, objects and references. The accepted values still depend on the target schema.
- **71 of 71 checks at each layer.** The [pinned 1.0 suite](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/fixtures/openui-spec/README.md) runs 58 programs in batch and streaming modes, one group of 19 validations and 12 interaction scenarios. The engine and the [live adapter](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/live-conformance.test.mjs) use the upstream fixture library and simulated tools. Both run the same cases. The narrower Page API adapts ten examples separately.
- **55 of 55 displayable programs.** Three upstream cases intentionally lack a renderable root. The [Drupal kernel test](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_elements/tests/src/Kernel/LiveProgramsTest.php) validates the remaining trees and checks 154 native component instances in order.
- **Three controlled actions.** The Page interaction library supports constrained `@Set` switches, a visible `@ToAssistant` follow-up and a preview-approved `@OpenUrl` link when the host permits them. [Named edits](buildathon/evidence/edit.openui) preserve unchanged regions. The [timing notes](coverage.md) explain the stream measurements.

**Limits.** The counts measure [specific programs, calls and native renders](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md). They do not establish official certification, every React widget or all optional arguments. For example, charts support grouped and stacked bars without custom stack groups. The editable examples have no tool access. The planner registers a read-only View and a review action. Only a separate confirmation creates an unpublished local draft. The recording shows the full Canvas editor. The sandbox exposes selected editing controls.

## Offline recipe checks

The [catalog test](../examples/sandbox/catalog-smoke.mjs) loads the shipped worker, takes Chrome offline and checks the rendered HTML against the Drupal recipe catalog.

| Check | Expected result |
| --- | --- |
| 11 recipes × 2 languages × 5 view modes | 110 entity renders with the correct title and mode. Card, Guest menu, Kitchen, Shopping list and Print layout. |
| 11 recipes × 2 languages × 6 fields | 132 field checks covering summary, prep time, cooking time, servings, difficulty and ingredients. |
| 11 recipes × 2 languages × 2 photo displays | 44 locally decoded images. |
| One approved View with 3 filters | Prep time, difficulty and category return the expected IDs among the six editable recipes. |
| Access and isolation | The restricted reader cannot open either element library. All three profiles reject requests using another library’s session. The editable samples cannot render live form inputs. |

## Reproduce the results

1. Follow [Verify the demo](../README.md#verify-the-demo) to check out the matching renderer and replay the recorded requests. In the renderer checkout run `npm ci`, `npm run conformance`, `npm run conformance:live` and `npm test`.
2. Run the [sandbox build and six Chrome checks](sandbox.md#build-and-test). The build invokes `openui:doctor --fail-on-warning` and the 33 sample renders before restricting the libraries. It also [audits the public files and database](sandbox.md#privacy-and-the-public-bundle).
3. See the [Pages workflow](../.github/workflows/sandbox.yml) for the exact commands and [build results](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml) for the CI run summary.
