# OpenUI for Drupal · From a chat to a meal plan

[Watch the two-minute walkthrough](OpenUI-for-Drupal-Extended.mp4) · [Watch the one-minute cut](OpenUI-for-Drupal-Showcase.mp4) · [Try it in your browser](https://ronaldtebrake.github.io/drupal_mcp_apps/)

OpenUI for Drupal renders AI replies with the site’s own components. We connected Drupal AI Chatbot to Umami, Drupal’s sample food magazine. Follow garlic mushrooms on toast and watercress soup from a chatbot reply into a meal plan, a saved Drupal menu and an editable Canvas page.

| Scene | Extended · 2:00 | Buildathon · 1:00 |
| --- | --- | --- |
| OpenUI for Drupal | 00:00 | 00:00 |
| The Umami demo and Drupal AI Chatbot | 00:05 | 00:05 |
| One OpenUI edit replaces the pasta | 00:14 | 00:09 |
| Replay the answer, translate it and check access | 00:22 | — |
| Plan these dishes with all 14 common OpenUI calls | 00:34 | 00:15 |
| One Drupal View supplies the chart and the table | 00:42 | 00:21 |
| Review and confirm the draft | 00:52 | 00:27 |
| Drupal view modes for the same two recipes | 00:57 | 00:28 |
| Living answers after a recipe revision | 01:09 | 00:31 |
| Two editable recipe blocks in Drupal Canvas | 01:25 | 00:37 |
| The same renderer in Drupal and Codex | 01:41 | 00:43 |
| OpenUI compatibility and live Twig output | 01:46 | 00:48 |
| OpenUI as a native Drupal renderer | 01:52 | 00:53 |

Both MP4s include 1080p video, stereo sound, selectable English captions and chapter markers.

| Cut | Captions | Chapters | Cover |
| --- | --- | --- | --- |
| Buildathon | [WebVTT](OpenUI-for-Drupal-Showcase.en.vtt) | [WebVTT](OpenUI-for-Drupal-Showcase.chapters.vtt) | [Drupal AI Chatbot](OpenUI-for-Drupal-Showcase.jpg) |
| Extended | [WebVTT](OpenUI-for-Drupal-Extended.en.vtt) | [WebVTT](OpenUI-for-Drupal-Extended.chapters.vtt) | [Guest menu](OpenUI-for-Drupal-Extended.jpg) |

## What the numbers mean

- **14 of 14 common calls.** The [meal planner program](../../examples/sandbox/planner.js) uses every component name in the [OpenUI syntax guide’s common signatures](https://www.openui.com/docs/openui-lang/syntax). Expand **See OpenUI source** to follow the form value into the View query, chart and table.
- **71 of 71 checks.** The live Drupal adapter passes all 12 interaction cases and 59 program and validation cases in the pinned OpenUI 1.0 suite. These tests use the upstream fixture library and simulated tools. Drupal’s kernel test rendered all **55 programs with a displayable root**.
- **33 installed Drupal components at recording time.** The films show the build checks for that version. The current demo checks **74 installed Drupal components**. The narration, footage and transcripts below describe the recorded version.

### Try the expanded library

Open [Compatibility](https://ronaldtebrake.github.io/drupal_mcp_apps/#compatibility) and choose **Standard library**. Pick any of the **82 OpenUI calls** to inspect its example and live Drupal output. Choose **Numbered list** to edit the menu from the film. The [coverage report](../compatibility.md) explains which checks compare component names, argument order, interaction behavior and native Drupal rendering.

## What was recorded

- **Drupal AI Chatbot and Codex.** The [original Drupal recording](evidence/Drupal-AI-continuous.mp4) shows the comparison and follow-up. The [Codex recording](evidence/MCP-App-continuous.mp4) shows the Drupal Umami tool, the composer and a user browsing the MCP App. Both hosts use the same OpenUI renderer. The compact line in the margin is the sandbox equivalent of the [recorded assignment](evidence/edit.openui).
- **Browser demo.** The conversation is a replay. Drupal, PHP and SQLite run in the tab. We recorded one session through Review, Meal planner, a saved menu, a recipe revision and the Canvas draft. The edit trims waits and speeds up some interactions. No hosted model or API key is needed to repeat these steps.
- **Full Drupal Canvas editor.** The visual editor runs on a separate local Drupal 11.4.15 site with Canvas 1.14.2. We set up the same menu, recipe IDs and 12-minute revision there. The sites do not exchange data. In the extended cut the editor changes the toast to Kitchen. Both cuts show the toast moving below the soup.
- **Production.** The cuts use the [original film’s](README.md) animated branding, English narration generated with ElevenLabs and the original instrumental score, *Kitchen Light*. See the [Umami photo credits](README.md#credits).

## Reproduce the result

1. In the [dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/), choose **Find a quicker main**, then **Review these recipes**. Try **Español** and **Restricted**, then return to **English**.
2. Select **Plan these dishes**. The planner starts with the toast and soup in *Dinner in a hurry*. Choose **Up to 5 minutes**. The View filters four recipes down to two. Switch from **Prep time** to **Recipes**. Return to **Up to 10 minutes** to bring the soup back.
3. Choose **Review two dishes** and check both titles. Confirm with **Create local draft**. Drupal saves references to the toast (20) and soup (4).
4. Switch through **Guest menu**, **Kitchen**, **Shopping list** and **Print layout**. Tick the mushrooms on the shopping list. Return to **Guest menu**.
5. Choose **Edit a recipe**, change the toast’s prep time from 3 to 12 and select **Save revision**. The toast stays on the menu. Its **In View** value changes to **No**. Raise the limit to **15 min** to see it qualify again.
6. Choose **Create Canvas page**. Set the toast to **Kitchen**, then choose **Move down**. The Canvas page serves soup first. The menu keeps its original order. [Run Drupal Studio with Canvas](../../examples/umami-site/README.md#drupal-studio-and-canvas) to use the full visual editor and its Layers menu.

[Browser guide](../sandbox.md) · [Walkthrough checks](../../examples/sandbox/story-smoke.mjs) · [Meal planner checks](../../examples/sandbox/live-smoke.mjs) · [Native site checks](../../examples/sandbox/site-smoke.mjs) · [Checksums](SHA256SUMS)

## Buildathon transcript

**00:00** OpenUI for Drupal renders AI replies with your site’s own components.

**00:05** For this demo, we connected Drupal’s chatbot to Umami’s recipes.

**00:09** I ask for a quicker main. One line of OpenUI changes the pasta to toast.

**00:14** The soup stays put.

**00:15** Let’s plan a menu with those same two dishes.

**00:18** The meal planner uses all 14 common OpenUI calls.

**00:22** One Drupal View powers both the chart and the table.

**00:25** At ten minutes, the soup is back.

**00:27** I save the pair, then switch from guest menu to kitchen instructions.

**00:31** Correct the prep time, and the menu updates without another model call.

**00:35** Raise the limit to fifteen, and it’s back.

**00:37** In Drupal Canvas, each recipe becomes an editable block.

**00:41** And I’ll move the soup up to serve it first.

**00:43** In Codex, the same OpenUI renderer displays Drupal cards through an MCP app.

**00:48** The Drupal adapter passes all 71 checks in our OpenUI 1.0 suite.

**00:54** OpenUI for Drupal, a renderer built on native Drupal features.

## Extended transcript

**00:00** OpenUI for Drupal renders AI replies with your site’s own components.

**00:05** For this demo, we set up Umami, Drupal’s sample food magazine, and connected its recipes to Drupal AI Chatbot.

**00:12** Here, the chatbot compares pasta and soup.

**00:15** Can we make it quicker?

**00:17** One line swaps the pasta for mushrooms on toast.

**00:20** The soup stays put.

**00:22** Try that same answer in your browser.

**00:24** The conversation is recorded.

**00:26** Drupal runs right here in the tab.

**00:28** Switch to Spanish, and Drupal finds the translation.

**00:31** A reader without access gets no preview.

**00:34** Let’s plan a menu with those same two dishes.

**00:37** This planner uses all 14 common component calls in the OpenUI syntax guide.

**00:42** Set a five-minute prep limit, and OpenUI runs a Drupal View.

**00:46** Four recipes become two.

**00:48** The chart and table show the same results.

**00:50** At ten minutes, the soup is back.

**00:52** I review the pair and confirm the draft.

**00:55** Drupal saves two references.

**00:57** OpenUI renders those recipes in four Drupal view modes.

**01:01** Switch to Kitchen, and you get ingredients and instructions.

**01:04** A field formatter turns the ingredients into a shopping checklist.

**01:08** There’s a print layout, too.

**01:09** But the toast actually takes twelve minutes.

**01:12** I’ll correct the recipe and save a new revision.

**01:15** The menu still has both dishes, and now it shows twelve.

**01:18** The toast drops out of the View.

**01:20** Raise the limit to fifteen, and it’s back.

**01:22** That’s a living answer, without another model call.

**01:25** The menu we built with OpenUI becomes a draft in Drupal Canvas.

**01:29** Here’s the full editor, with one block per recipe.

**01:32** I’ll switch just the toast to Kitchen.

**01:36** There’s our twelve-minute prep time.

**01:38** And I’ll move the soup up to serve it first.

**01:41** In Codex, the same OpenUI renderer displays Drupal cards through an MCP app.

**01:46** The Drupal adapter passes all 71 checks in our OpenUI 1.0 suite.

**01:51** That’s OpenUI for Drupal, a renderer built around native Drupal features, from Twig templates and permissions to Views and Canvas.
