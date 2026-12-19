# Renderer compatibility

[**Explore all 82 calls**](https://ronaldtebrake.github.io/drupal_mcp_apps/?component=LineChart#compatibility) · [Try Meal planner](https://ronaldtebrake.github.io/drupal_mcp_apps/#live) · [Watch the walkthrough](buildathon/Showcase.md) · [Install the renderer](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/README.md#install-this-checkout)

Choose **Standard library** and select a call. Compare the OpenUI source with live Drupal output. The programs are fixed examples. The dinner picker replays a recorded conversation. All rendering runs in the browser without a model key.

| Measure | Result | What was tested |
| --- | ---: | --- |
| [OpenUI standard library](#standard-library) | **82/82** | Component names and argument order in `@openuidev/react-ui` 0.20.3, exercised in 30 programs. |
| [OpenUI 1.0 interactions](#what-the-language-tests-establish) | **12/12** | Inputs, clicks, state, host events and simulated tool calls through the live adapter. |
| [OpenUI 1.0 program and validation cases](#what-the-language-tests-establish) | **59/59** | 58 programs plus one group of 19 validations. Together with the 12 interactions, these make up the 71 OpenUI 1.0 checks. |
| [Installed Drupal components](#which-drupal-components-work) | **74/74** | Native rendering on the demo’s Drupal 11.4.15 Umami site, including 57 OpenUI Elements components. |

The [Renderer rubric](https://www.burnthechat.com/leaderboard/) gives equal weight to the three criteria below.

| Criterion | Try it | What to look for |
| --- | --- | --- |
| OpenUI Lang coverage | In **Meal planner**, try **Next pair**, then choose **Up to 5 minutes**. Switch from **Recipes** to **Prep time**. | The pair changes without a new query. The filter reruns Drupal Views, taking the result from four recipes to two. The tabs share the same rows. **See OpenUI source** shows the program. |
| Streaming | [Open Dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/#dinner). Pause on the first card. Resume, favourite the soup and ask for a quicker main. | The first card arrives before the full answer. A one-line edit swaps the main. The soup keeps its heart. **Inspect OpenUI Lang** shows the source, timing, requests and DOM changes. |
| Native code and ease of use | [Review](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) the same recipes in Spanish and as a restricted reader. Try [Views](https://ronaldtebrake.github.io/drupal_mcp_apps/#views) or follow the [Canvas steps](../README.md#quick-start-for-judges). | The same references produce different Drupal output according to account, language, display and revision. [The integration example](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/README.md) shows the browser API. |

## Standard library

The [registry test](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/standard-library.test.mjs) compares the live renderer with the [pinned argument list](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/fixtures/standard-signatures.json) for the [upstream standard library](https://unpkg.com/@openuidev/react-ui@0.20.3/src/genui-lib/openuiLibrary.tsx). It checks that all 82 names occur in evaluated programs and compares each complete result with its streamed result. The [Drupal kernel test](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/tests/src/Kernel/StandardLibraryTest.php) validates the same trees and checks the rendered components.

| Examples | Programs | Try in **Standard library** |
| --- | ---: | --- |
| [Cards and content](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/fixtures/standard/cards.json) | 9 | Select `ImageGallery` to see three Umami photos resolved from Drupal Media IDs. Compare `CompositeCardItem` and `VisualCardItem` to see how layouts share slots. |
| [Charts](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/fixtures/standard/charts.json) | 9 | Choose `Point`. Its example passes points to `ScatterSeries`, then to `ScatterChart`. Drupal draws the SVG and supplies a data table. |
| [Layout and navigation](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/fixtures/standard/layout.json) | 7 | Try `Accordion` or switch tabs with the keyboard in `Tabs`. |
| [Forms and editable data](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/fixtures/standard/forms.json) | 5 | Inspect a `DatePicker`, `Slider` or `EditableTable` rendered with Drupal form elements. |

**Why 82 calls map to 56 SDCs.** Data calls such as `Series`, `SelectItem` and `Col` supply values to a parent. Several layouts share a template. The 30 programs use 56 distinct [Single Directory Components](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/README.md#standard-library). The buildathon card adds `Stat` as a Drupal extension, bringing OpenUI Elements to 57. The [check of installed components](#which-drupal-components-work) covers 17 more SDCs supplied by the site.

## One program, 14 common calls

The [planner program](../examples/sandbox/planner.js) uses all 14 names in the [OpenUI syntax guide’s common signatures](https://www.openui.com/docs/openui-lang/syntax). The [browser test](../examples/sandbox/live-smoke.mjs) verifies the native outputs offline. The planner is a fixed example. The dinner picker replays a recorded conversation.

| OpenUI calls | What Drupal does |
| --- | --- |
| `Stack`, `Card`, `TextContent` | Twig renders the form container and the suggested pair as statements arrive. |
| `Form`, `FormControl`, `Input`, `Select` | Drupal renders labels and form elements. Clear the menu name and press **Review two dishes** to see a validation error. |
| `Button`, `Buttons` | `@Set` cycles the pair. `@Reset` restores the defaults. `@Run` asks Drupal to review the selected references. A separate click confirms the draft. |
| `Tabs`, `TabItem`, `Table`, `Col`, `BarChart` | A Drupal behavior handles keyboard navigation. The View supplies both the table and the chart, including its expandable data table. |

The planner also uses `SelectItem` and `Series` to supply options and values. The [mapping test](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/project.test.mjs) combines the planner and buildathon examples in one program, covering 20 calls and 16 distinct SDCs.

## Which Drupal components work?

The [build check](../examples/sandbox/catalog-check.php) validates and renders examples under the limited demo account before the browser archive restricts the available libraries. It checks the resulting HTML against the installed catalog. The [component browser scene](buildathon/Showcase.md) shows this count alongside the 82 standard calls and the 12 interaction checks.

| Provider | Rendered | Installed IDs or source |
| --- | ---: | --- |
| OpenUI Elements | 57/57 | [SDC definitions, Twig and assets](https://github.com/ronaldtebrake/drupal_mcp_apps/tree/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/components) |
| OpenUI Content | 3/3 | `columns`, `entity`, `field` |
| Umami | 9/9 | `badge`, `banner`, `branding`, `card`, `disclaimer`, `footer-block`, `header`, `read-more`, `title` |
| Navigation | 4/4 | `badge`, `message`, `title`, `toolbar-button` |
| Canvas | 1/1 | `image` |

The checks use representative configurations. For example, the Umami banner check uses the image slot. Its declared `content` slot and the template’s `banner_content` block have different names. The Canvas image check is separate from the [editorial workflow](../examples/sandbox/story-smoke.mjs), which creates a real unpublished Canvas page, changes a block’s view mode and reorders the blocks.

The public sandbox restricts direct calls to **three libraries**. The live library used by Standard library and Meal planner allows 57 elements. The editable card and list allow eight of those same elements. Recipe previews use three content components. The recipe output also contains Umami’s card, title, badge and read-more components. Those four are already in the table. On another site, run `vendor/bin/drush openui:doctor` for compatible schema counts by provider or `vendor/bin/drush openui:catalog` for individual results.

## What the language tests establish

- **Four component families.** The [buildathon example](https://www.burnthechat.com/leaderboard/) uses `Card`, `CardHeader`, `Stat` and `Button`. The statistic “188” is sample data. The second example uses `Stack`, `TextContent`, `ListBlock` and `ListItem`. Drupal renders the actual Twig templates. The [browser test](../examples/sandbox/coverage-smoke.mjs) verifies four successive card previews, a local button click, a list, an edited card and invalid inputs.
- **Eight expression forms.** The [Page parser tests](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/coverage.test.mjs) cover the [syntax reference](https://www.openui.com/docs/openui-lang/syntax) forms for calls, strings, numbers, booleans, null, arrays, objects and references. The accepted values still depend on the target schema.
- **12 of 12 interactions and 59 of 59 program and validation cases.** The [pinned 1.0 suite](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/fixtures/openui-spec/README.md) runs 58 programs in batch and streaming modes, one group of 19 validations and 12 interaction scenarios. The engine and the [live adapter](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/tests/live-conformance.test.mjs) run the same 71 checks. The adapter exercises input and click handlers with the upstream fixture library and simulated tools. The narrower Page API adapts ten examples separately.
- **55 of 55 displayable programs.** Three upstream cases intentionally lack a renderable root. The [Drupal kernel test](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/tests/src/Kernel/LiveProgramsTest.php) validates the remaining trees and checks 154 native component instances in order.
- **Three controlled actions.** The Page interaction library supports constrained `@Set` switches, a visible `@ToAssistant` follow-up and a preview-approved `@OpenUrl` link when the host permits them. [Named edits](buildathon/evidence/edit.openui) preserve unchanged regions. The [timing notes](coverage.md) explain the stream measurements.

**Limits.** The 82-call comparison covers names, positional arguments and the programs above. It does not certify every value, interaction, optional argument or visual detail from the React implementation. Drupal retains its own behavior and access rules. For example, [images](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/README.md#image-access) use access-checked Media or approved core assets. Charts accept up to eight series. The [module guide](https://github.com/ronaldtebrake/drupal_mcp_apps/blob/d9be8f2f6962bd3a88e28d08fdb93b94afd35410/modules/openui_elements/README.md) lists the output and limits by family.

The editable samples have no tool access. The planner registers a read-only View and a review action. Only a separate confirmation creates an unpublished local draft. The recording shows the full Canvas editor. The sandbox exposes selected editing controls.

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
2. Run the [sandbox build and seven Chrome checks](sandbox.md#build-and-test). The build invokes `openui:doctor --fail-on-warning` and checks all 74 installed components before restricting the libraries. It also [audits the public files and database](sandbox.md#privacy-and-the-public-bundle).
3. See the [Pages workflow](../.github/workflows/sandbox.yml) for the exact commands and [build results](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml) for the CI run summary.
