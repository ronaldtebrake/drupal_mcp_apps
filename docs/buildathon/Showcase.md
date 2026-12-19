# OpenUI for Drupal · From a chat to a meal plan

[Watch the two-minute walkthrough](OpenUI-for-Drupal-Extended.mp4) · [Watch the one-minute cut](OpenUI-for-Drupal-Showcase.mp4) · [Try it in your browser](https://ronaldtebrake.github.io/drupal_mcp_apps/)

OpenUI for Drupal renders AI replies with the site’s own components. We connected Drupal AI Chatbot to Umami, Drupal’s sample food magazine.

**1 · Try the demo.** Keep the soup and swap the pasta for mushrooms on toast. Explore the component browser, plan a meal and correct a recipe. Watch the saved menu update, then turn it into a Canvas draft.

**2 · See it in Drupal.** Open the same menu in the full Canvas editor and move the soup first. Revisit the original pasta and soup in Drupal AI Chatbot, then mark the pasta as a favourite in Codex. The MCP app remembers that choice when the pasta comes back.

| Scene | Extended · 2:00 | Buildathon · 1:00 |
| --- | --- | --- |
| OpenUI for Drupal | 00:00 | 00:00 |
| **1 · Try the Umami demo** | **00:05** | **00:05** |
| One OpenUI edit replaces the pasta | 00:12 | 00:09 |
| Change Drupal accounts and check permission to render content | 00:18 | — |
| Component browser · 82 standard components and 12 interaction cases | 00:24 | 00:13 |
| Plan these dishes with all 14 common OpenUI calls | 00:34 | 00:19 |
| Filter a Drupal View, then compare prep times | 00:37 | 00:22 |
| Review and confirm the draft | 00:47 | — |
| Drupal view modes for the same two recipes | 00:52 | 00:27 |
| Living answers · saved menu and View matches | 01:04 | 00:30 |
| View matches on the saved menu | 01:12 | 00:33 |
| Create a Canvas draft | 01:20 | 00:37 |
| **2 · The full Drupal Canvas editor** | **01:24** | **00:38** |
| The original reply in Drupal AI Chatbot | 01:36 | 00:43 |
| Codex · Keep a favourite while browsing Drupal recipes | 01:41 | 00:47 |
| OpenUI as a native Drupal renderer | 01:52 | 00:54 |

Both MP4s include 1080p video, stereo sound, selectable English captions and chapter markers.

| Cut | Captions | Chapters | Cover |
| --- | --- | --- | --- |
| Buildathon | [WebVTT](OpenUI-for-Drupal-Showcase.en.vtt) | [WebVTT](OpenUI-for-Drupal-Showcase.chapters.vtt) | [Dinner picker](OpenUI-for-Drupal-Showcase.jpg) |
| Extended | [WebVTT](OpenUI-for-Drupal-Extended.en.vtt) | [WebVTT](OpenUI-for-Drupal-Extended.chapters.vtt) | [Guest menu](OpenUI-for-Drupal-Extended.jpg) |

## What the numbers mean

- **14 of 14 common calls.** The [meal planner program](../../examples/sandbox/planner.js) uses every component name in the [OpenUI syntax guide’s common signatures](https://www.openui.com/docs/openui-lang/syntax). Expand **See OpenUI source** to follow the form value into the View query, chart and table.
- **82 of 82 standard calls.** The renderer matches the names and argument order of OpenUI 0.20.3. The [browser test](../../examples/sandbox/standard-smoke.mjs) selects every call across 30 example programs and checks the Drupal output.
- **12 of 12 interaction cases.** The live adapter passes all 71 checks in the pinned OpenUI 1.0 suite, including 12 interactions and 59 program and validation cases. These tests use the upstream fixture library and simulated tools. Drupal’s kernel test rendered all **55 programs with a displayable root**.
- **74 installed Drupal components.** The [build check](../../examples/sandbox/catalog-check.php) renders a sample of each component on the Umami site. The 82 OpenUI calls use 56 Drupal Single Directory Components. Some calls share Twig templates and others supply data to their parent, such as a column in a table.

### Try the expanded library

[Try the table from the film](https://ronaldtebrake.github.io/drupal_mcp_apps/?component=Table#compatibility). The component browser pairs each example with its OpenUI source and live Drupal output. The table illustrates local state. The [coverage report](../compatibility.md) explains the separate conformance tests and the limits of the component comparison.

## What was recorded

- **Drupal AI Chatbot and Codex.** The [original Drupal recording](evidence/Drupal-AI-continuous.mp4) shows the comparison and follow-up. The [Codex recording](evidence/MCP-App-continuous.mp4) shows the Drupal Umami tool, the composer and a user browsing the MCP App. Both hosts use the same OpenUI renderer. In Codex, the user selects the heart on the pasta, then clicks **Next recipe** four times. Quiche, pizza and curry pass by while the soup stays put. The pasta returns with the red heart still selected. We trimmed a visit to the ingredients list between the pizza and curry. The [uncut recording](evidence/MCP-App-continuous.mp4) shows the original sequence. The compact line in the margin is the sandbox equivalent of the [recorded assignment](evidence/edit.openui).
- **Browser demo.** Dinner picker replays two saved AI replies. PHP 8.4 runs in WebAssembly and boots Drupal 11 with SQLite in the tab. Drupal renders the cards, checks permissions, runs the View and saves revisions locally. The film combines takes of the same Umami demo and trims loading time. No hosted model or API key is needed.
- **Access check.** Review starts as the Umami editor. [The sandbox](../../examples/sandbox/sandbox.php) switches to a separate [restricted account](../../examples/sandbox/images.php) and asks Drupal to render the same OpenUI composition. The reader lacks **Render configured content through OpenUI**. Drupal returns no preview HTML. The sandbox contains only public sample data.
- **Component browser.** Drupal resolves the gallery images from Media. Switching to Table loads a separate soup and toast example. The click updates the first course in that example only.
- **Full Drupal Canvas editor.** The visual editor runs on a separate local Drupal 11.4.15 site with Canvas 1.14.2. We set up the same menu, recipe IDs and 12-minute revision there. The sites do not exchange data. In the extended cut the editor changes the toast to Kitchen. Both cuts show the toast moving below the soup.
- **Production.** The cuts use the [original film’s](README.md) animated branding, English narration generated with the creator’s saved ElevenLabs voice and the original instrumental score, *Kitchen Light*. See the [Umami photo credits](README.md#credits).

## Reproduce the result

1. In the [dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/), choose **Find a quicker main**, then **Review these recipes**. Select **Restricted reader**. Drupal switches the preview to a second account without permission to render content through OpenUI. Try **Editor · Español** to see the translation. Return to **Editor · English** to plan the menu.
2. **Try the component browser.** Choose **Compatibility → Standard library**. Under **OpenUI component**, select **ImageGallery**, then **Table**. Click **Toast first**. Only the Twig preview changes. Select **Close** to return to Review.
3. Select **Plan these dishes**. The planner starts with the toast and soup in *Dinner in a hurry*. Choose **Up to 5 minutes**. The **Recipes** table shrinks from four rows to two. Only toast and pasta qualify. Return to **Up to 10 minutes** to bring back the soup. Open **Prep time** to compare the same results in minutes per recipe.
4. Choose **Review two dishes** and check both titles. Confirm with **Create local draft**. Drupal saves references to the toast (20) and soup (4).
5. Switch through **Guest menu**, **Kitchen**, **Shopping list** and **Print layout**. Tick the mushrooms on the shopping list. Return to **Guest menu**.
6. In **Guest menu**, select **Edit a recipe**. Change the toast’s prep time from 3 to 12 minutes and choose **Save revision**. The saved menu still has both dishes and shows the new time. Select **View matches**. Only the soup meets the ten-minute limit. Select **15 min** to bring the toast back, then **All dishes** to return to the full menu.
7. Choose **Create Canvas page**. Set the toast to **Kitchen**, then choose **Move down**. The Canvas page serves soup first. The menu keeps its original order. [Run Drupal Studio with Canvas](../../examples/umami-site/README.md#drupal-studio-and-canvas) to use the full visual editor and its Layers menu.

**Try the Codex interaction.** In the [local MCP picker](../../README.md#try-it-on-a-live-drupal-site), select the pasta’s heart and choose **Next recipe** four times. The marked pasta comes back. In the [browser demo](../sandbox.md), choose **Find a quicker main** first. That demo includes toast as a fifth main. Mark the toast and choose **Next recipe** five times to see the same behaviour.

[Browser guide](../sandbox.md) · [Walkthrough checks](../../examples/sandbox/story-smoke.mjs) · [Meal planner checks](../../examples/sandbox/live-smoke.mjs) · [Component browser checks](../../examples/sandbox/standard-smoke.mjs) · [Native site checks](../../examples/sandbox/site-smoke.mjs) · [Checksums](SHA256SUMS)

## Buildathon transcript

**00:00** OpenUI for Drupal renders AI replies with your site’s own components.

**00:05** WebAssembly runs Drupal’s Umami demo in this tab.

**00:09** One click swaps pasta for toast. The soup stays put.

**00:13** Try all 82 standard OpenUI components. Drupal passes all 12 interaction tests.

**00:19** Let’s plan a menu with those same two dishes.

**00:22** Four recipes drop to two. At ten minutes, the soup returns.

**00:27** I save the pair, then switch from guest menu to kitchen instructions.

**00:30** The toast now takes twelve minutes. Only the soup fits the filter.

**00:35** At fifteen, both recipes are back.

**00:37** In Drupal Canvas, each recipe becomes an editable block.

**00:41** And I’ll move the soup up to serve it first.

**00:43** Here’s the original reply in Drupal AI Chatbot.

**00:48** In Codex, I’ll mark the pasta as a favourite.

**00:51** Four clicks later, the heart’s still there.

**00:54** OpenUI for Drupal, a renderer built on native Drupal features.

## Extended transcript

**00:00** OpenUI for Drupal renders AI replies with your site’s own components.

**00:05** We built this demo with Umami, Drupal’s sample food magazine.

**00:09** WebAssembly runs Drupal right here in your browser.

**00:13** I ask for a quicker main. One line of OpenUI changes the pasta to toast.

**00:17** The soup stays put.

**00:19** Switch to a different Drupal account. This reader lacks permission to render content through OpenUI.

**00:24** Try the table in the component browser. I’ll serve the toast first.

**00:28** Drupal renders all 82 standard OpenUI components, and passes all 12 interaction tests.

**00:34** Let’s plan a menu with those same two dishes.

**00:37** One Drupal View finds four recipes.

**00:39** At five minutes, only toast and pasta qualify.

**00:42** Ten brings back the soup.

**00:44** Each bar shows prep time in minutes.

**00:47** I review the pair and confirm the draft.

**00:50** Drupal saves two references.

**00:52** OpenUI renders those recipes in four Drupal view modes.

**00:55** Switch to Kitchen, and you get ingredients and instructions.

**00:59** A field formatter turns the ingredients into a shopping checklist.

**01:02** There’s a print layout, too.

**01:04** But the toast actually takes twelve minutes.

**01:06** I’ll correct the recipe and save a new revision.

**01:09** The saved menu now shows twelve minutes.

**01:11** Filter those dishes through Drupal Views. At ten minutes, only the soup qualifies.

**01:15** At fifteen, both recipes are back.

**01:18** That’s a living answer, without another model call.

**01:20** The menu we built with OpenUI becomes a draft in Drupal Canvas.

**01:24** Now here’s that menu in Drupal’s full Canvas editor.

**01:28** I’ll switch just the toast to Kitchen.

**01:31** There’s our twelve-minute prep time.

**01:33** And I’ll move the soup up to serve it first.

**01:36** Remember the pasta and soup? Here’s the original reply in Drupal AI Chatbot.

**01:41** In Codex, an MCP app renders the same Drupal cards.

**01:45** I’ll tap the heart on the pasta, then browse the other mains.

**01:49** Back to the pasta. The heart’s still there.

**01:52** That’s OpenUI for Drupal, a renderer built around native Drupal features, from Twig templates and permissions to Views and Canvas.
