# OpenUI for Drupal in one minute

[Watch the showcase](OpenUI-for-Drupal-Showcase.mp4) · [English captions](OpenUI-for-Drupal-Showcase.en.vtt) · [Try it yourself](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [Browser tests](../../examples/sandbox/studio-smoke.mjs)

The first conversation replays two recorded Drupal AI Chatbot turns. The cards, access checks, View, recipe revision and collection draft run live in Drupal 11 inside Chrome. The film is silent with on-screen captions. It follows one continuous browser session, with the wait for the filtered View shown at double speed.

| Time | On-screen caption |
| --- | --- |
| 00:00 | Drupal renders the pasta before the reply finishes. |
| 00:04 | Favourite the soup. Now ask for a quicker main. |
| 00:07 | One line changes the main. The soup keeps its heart. |
| 00:11 | @Set brings the pasta back. |
| 00:14 | The compact OpenUI program takes 170 bytes. |
| 00:17 | The compact edit takes 23 bytes. |
| 00:20 | Let’s rename the soup in Drupal. |
| 00:24 | The title changes. The OpenUI stays the same. |
| 00:28 | Drupal loads the Spanish translation. |
| 00:32 | This reader gets no preview. |
| 00:35 | Four recipes take ten minutes or less to prep. |
| 00:39 | Set a five-minute limit. OpenUI reruns the View. |
| 00:42 | Two recipes qualify. No new AI call. |
| 00:45 | Back in Studio, save the pair as a collection. |
| 00:48 | Review the recipes before saving. |
| 00:51 | Drupal saved an unpublished draft. |
| 00:54 | Drupal, PHP and SQLite ran in this tab. |

## Reproduce the result

1. Follow the [sandbox walkthrough](../sandbox.md). Open the inspector to check the streamed source, DOM changes and live picker values.
2. In Studio, change the main, rename the soup to “Garden watercress soup” and compare the English, Spanish and restricted previews. The Spanish title belongs to a separate translation. The mushrooms fall back to English.
3. In Prep time, change the limit from 10 to 5 minutes. The View narrows the list from four recipes to two.
4. Return to Studio. Save the reviewed collection. The receipt shows a new unpublished node with recipe references 20 and 4. Node and revision numbers can vary. Reload to discard all changes.

The [original narrated walkthrough](README.md) shows the Drupal AI Chatbot and MCP Apps integrations. See [credits](README.md#credits) for photo attribution.
