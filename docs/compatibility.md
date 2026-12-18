# Renderer compatibility

[**Run the two live examples**](https://ronaldtebrake.github.io/drupal_mcp_apps/#compatibility) · [Watch the walkthrough](buildathon/Showcase.md) · [Install the renderer](https://git.drupalcode.org/project/openui/-/blob/1.0.x/README.md#install-this-checkout)

**25 of 25 installed Drupal components rendered a sample successfully.** This measures the Drupal 11.4.15 Umami installation used for this demo. OpenUI lets each renderer define its own library. The [Renderer rubric](https://www.burnthechat.com/leaderboard/) gives equal weight to the three criteria below.

| Criterion | Try it | What to look for |
| --- | --- | --- |
| OpenUI Lang coverage | In **Compatibility**, run **Buildathon card**, click **Ship it**, then choose **Numbered list**. | The two programs exercise all four recommended families. The count reaches 8 of 8 native elements. Edit a string and stream it again. |
| Streaming | [Open Dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/#dinner). Pause on the first card. Resume, favourite the soup and ask for a quicker main. | The first card arrives before the full answer. A one-line edit swaps the main. The soup keeps its heart. **Inspect OpenUI Lang** shows the source, timing, requests and DOM changes. |
| Native code and ease of use | [Review](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio) the same recipes in Spanish and as a restricted reader. Try [Views](https://ronaldtebrake.github.io/drupal_mcp_apps/#views) or follow the [Canvas steps](../README.md#quick-start-for-judges). | The same references produce different Drupal output according to account, language, display and revision. [The integration example](https://git.drupalcode.org/project/openui/-/blob/1.0.x/modules/openui_elements/README.md) shows the browser API. |

## Which Drupal components work?

The [build check](../examples/sandbox/catalog-check.php) compares the discovered catalog with these fixtures. For every ID it validates props and slots, renders through Drupal as the limited demo reader and checks the HTML for the correct component or native output and sample content. The build fails if an ID is missing, a new ID lacks a fixture or the expected output changes.

| Provider | Rendered | Installed IDs |
| --- | ---: | --- |
| OpenUI Elements | 8/8 | `stack`, `card`, `card-header`, `text-content`, `stat`, `list-block`, `list-item`, `button` |
| OpenUI Content | 3/3 | `columns`, `entity`, `field` |
| Umami | 9/9 | `badge`, `banner`, `branding`, `card`, `disclaimer`, `footer-block`, `header`, `read-more`, `title` |
| Navigation | 4/4 | `badge`, `message`, `title`, `toolbar-button` |
| Canvas | 1/1 | `image` |

This is one representative configuration per component. For example, the Umami banner check uses the image slot. Its declared `content` slot and the template’s `banner_content` block have different names. The Canvas image check is separate from the [editorial workflow](../examples/sandbox/story-smoke.mjs), which creates a real unpublished Canvas page, changes a block’s view mode and reorders the blocks.

The public sandbox restricts direct calls to **two independent libraries**. The first exposes the eight elements. The second exposes three content components. The recipe output also contains Umami’s card, title, badge and read-more components. Those four are already in the table. On another site, run `vendor/bin/drush openui:doctor` for compatible schema counts by provider or `vendor/bin/drush openui:catalog` for individual results.

## What the language tests establish

- **Four component families.** The [buildathon example](https://www.burnthechat.com/leaderboard/) uses `Card`, `CardHeader`, `Stat` and `Button`. The statistic “188” is sample data. The second example uses `Stack`, `TextContent`, `ListBlock` and `ListItem`. Drupal renders the actual Twig templates. The [browser test](../examples/sandbox/coverage-smoke.mjs) verifies four successive card previews, a local button click, a list, an edited card and invalid inputs.
- **Eight expression forms.** The [Page parser tests](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/coverage.test.mjs) cover the [syntax reference](https://www.openui.com/docs/openui-lang/syntax) forms for calls, strings, numbers, booleans, null, arrays, objects and references. The accepted values still depend on the target schema.
- **71 engine checks.** The [pinned 1.0 suite](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/fixtures/openui-spec/README.md) uses the upstream test library in Node.js. It runs 58 programs in batch and streaming modes, one validation group and 12 additional interaction replays. The [Drupal adapter suite](https://git.drupalcode.org/project/openui/-/blob/1.0.x/tests/upstream.test.mjs) adapts ten of those fixtures for Drupal. These overlapping suites measure parser and adapter behaviour separately from the native render check.
- **Three controlled actions.** The Page interaction library supports constrained `@Set` switches, a visible `@ToAssistant` follow-up and a preview-approved `@OpenUrl` link when the host permits them. [Named edits](buildathon/evidence/edit.openui) preserve unchanged regions. The [timing notes](coverage.md) explain the stream measurements.

**Limits.** This is a Drupal library with a supported [language subset](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/coverage.md). The element editor accepts plain text, numbered lists and a local button selection. It has no form submission, arbitrary tool calls, mutations or general state bindings. An approved read-only Views query runs through its own adapter. The browser replays recorded model replies, runs Drupal locally and uses no provider key. The recording shows the full Canvas editor. The sandbox exposes selected editing controls.

## Offline recipe checks

The [catalog test](../examples/sandbox/catalog-smoke.mjs) loads the shipped worker, takes Chrome offline and checks the rendered HTML against the Drupal recipe catalog.

| Check | Expected result |
| --- | --- |
| 11 recipes × 2 languages × 5 view modes | 110 entity renders with the correct title and mode. Card, Guest menu, Kitchen, Shopping list and Print layout. |
| 11 recipes × 2 languages × 6 fields | 132 field checks covering summary, prep time, cooking time, servings, difficulty and ingredients. |
| 11 recipes × 2 languages × 2 photo displays | 44 locally decoded images. |
| One approved View with 3 filters | Prep time, difficulty and category return the expected IDs among the six editable recipes. |
| Access and isolation | The restricted reader cannot open the element library. The recipe and sample sessions reject each other’s components and session IDs. |

## Reproduce the results

1. Follow [Verify the demo](../README.md#verify-the-demo) to check out the matching renderer and replay the recorded requests. In the renderer checkout run `npm ci`, `npm run conformance` and `npm test`.
2. Run the [sandbox build and five Chrome checks](sandbox.md#build-and-test). The build invokes `openui:doctor --fail-on-warning` and the 25 sample renders before restricting the libraries. It also [audits the public files and database](sandbox.md#privacy-and-the-public-bundle).
3. See the [Pages workflow](../.github/workflows/sandbox.yml) for the exact commands and [build results](https://github.com/ronaldtebrake/drupal_mcp_apps/actions/workflows/sandbox.yml) for the CI run summary.
