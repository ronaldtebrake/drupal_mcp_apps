# OpenUI for Drupal · Living answers

[Watch the buildathon cut](OpenUI-for-Drupal-Showcase.mp4) · [Watch the extended cut](OpenUI-for-Drupal-Extended.mp4) · [Try it in your browser](https://ronaldtebrake.github.io/drupal_mcp_apps/)

The toast takes 12 minutes to prepare. The menu still includes it, but a View limited to 10 minutes no longer does. Raise the limit to 15 and the toast returns. One Drupal edit changes both results without another model call.

| Scene | Buildathon · 1:00 | Extended · 2:00 |
| --- | --- | --- |
| The pasta appears before the soup in Drupal AI Chatbot | 00:03 | 00:04 |
| Codex calls Drupal and opens an MCP App | 00:08 | 00:12 |
| A follow-up replaces one recipe | 00:13 | 00:23 |
| Spanish translation and restricted access | — | 00:33 |
| Review and save an unpublished menu | 00:19 | 00:43 |
| Change a view mode and move a block in Drupal Canvas | 00:23 | 00:53 |
| Guest menu, Kitchen, Shopping list and Print layout | 00:32 | 01:13 |
| Change a Drupal View’s prep-time filter | 00:37 | 01:27 |
| Correct a recipe and compare the menu with the View | 00:43 | 01:37 |

Both MP4s include 1080p video, stereo sound, selectable English captions and chapter markers.

| Cut | Captions | Chapters | Cover |
| --- | --- | --- | --- |
| Buildathon | [WebVTT](OpenUI-for-Drupal-Showcase.en.vtt) | [WebVTT](OpenUI-for-Drupal-Showcase.chapters.vtt) | [Drupal AI Chatbot](OpenUI-for-Drupal-Showcase.jpg) |
| Extended | [WebVTT](OpenUI-for-Drupal-Extended.en.vtt) | [WebVTT](OpenUI-for-Drupal-Extended.chapters.vtt) | [Drupal Canvas](OpenUI-for-Drupal-Extended.jpg) |

## What was recorded

- **Two conversations.** The [Drupal AI Chatbot recording](evidence/Drupal-AI-continuous.mp4) shows the comparison and follow-up. The [Codex recording](evidence/MCP-App-continuous.mp4) shows the Drupal Umami tool, the original composer and a user browsing the MCP App. The two hosts use the same Drupal renderer. The 23-byte line in the margin is the sandbox’s compact equivalent of the [recorded assignment](evidence/edit.openui).
- **Native Drupal administration.** A separate local Drupal 11.4.15 site has the same two recipe references. The extended cut shows the confirmation screen, followed by footage of the Drupal Canvas 1.14.2 editor. The editor switches the toast to Kitchen and moves it below the soup. The Views and Manage display settings are stills from the administration screens on this site.
- **Drupal in the browser.** The [sandbox](../sandbox.md) runs its own Drupal installation with PHP and SQLite. The collection, recipe revision, displays and queries run there. Its chat uses recorded replies. The browser and native site have separate databases. The film cuts between recordings and trims waits.
- **Production.** The opening and closing animation come from the [original film](README.md). The new cuts use English narration generated with ElevenLabs and an original instrumental score, *Kitchen Light*. See the [Umami photo credits](README.md#credits).

## Reproduce the result

1. In [Studio](https://ronaldtebrake.github.io/drupal_mcp_apps/#studio), choose **Find a quicker main**. Switch to **Español**, try **Restricted**, then return to **English**.
2. Select **Save as draft**, review both recipes and create the draft. The menu references garlic mushrooms on toast (20) and watercress soup (4).
3. Switch between the four displays. Tick a mushroom ingredient in **Shopping list**. Open **Drupal Views** and lower the prep limit from 10 minutes to 5. Four dishes become two.
4. Restore the 10-minute limit and open the saved menu. Choose **Edit a recipe**, change the toast’s prep time from 3 to 12 and save the revision. The toast stays on the menu. Its **In View** value changes to **No**. Raise the limit to 15 in **Drupal Views** to see it again.
5. For the visual editor, [run Drupal Studio with Canvas](../../examples/umami-site/README.md#drupal-studio-and-canvas). From a saved collection, choose **Create Canvas page from saved collection** and **Create draft and open Canvas**. Open **Layers**, select an OpenUI content card, change **View mode** to **Kitchen** and use **Move down**. The browser sandbox provides its own reorder controls and a still of the full editor.

[Browser checks](../../examples/sandbox/studio-smoke.mjs) · [Native site checks](../../examples/sandbox/site-smoke.mjs) · [Checksums](SHA256SUMS)

## Buildathon transcript

**00:00** What if an AI answer could stay up to date?

**00:03** OpenUI streams real recipe cards into Drupal’s chatbot.

**00:07** In Codex, the same Drupal cards run inside an MCP App.

**00:12** Back in the chatbot, I ask for a quicker main.

**00:15** One line replaces the pasta.

**00:17** The soup stays put.

**00:19** I review the recipes and save an unpublished menu.

**00:23** On a full Drupal site, I can open the same pair in Drupal Canvas.

**00:27** Each recipe is a block I can move or configure.

**00:31** Back in the browser, four Drupal view modes use the same two recipes.

**00:37** Drupal Views supplies the filters.

**00:39** Set a five-minute prep limit, and four recipes become two.

**00:43** The toast takes twelve minutes to prepare, instead of three.

**00:47** It stays on the saved menu, but drops out of the ten-minute View.

**00:51** Raise the limit to fifteen, and it’s back.

**00:54** That’s a living answer, without another AI call.

**00:57** OpenUI for Drupal.

## Extended transcript

**00:00** What if an AI answer could stay up to date?

**00:03** OpenUI streams real recipe cards into Drupal’s chatbot.

**00:07** Watch the pasta appear before the soup.

**00:12** In Codex, the same Drupal cards run inside an MCP App.

**00:17** I can browse four mains without another model call.

**00:23** Back in the chatbot, I ask for a quicker main.

**00:29** One line replaces the pasta.

**00:31** The soup stays put.

**00:33** In our browser demo, Drupal checks the reader’s language and permissions.

**00:37** Here’s the Spanish translation.

**00:40** And this reader gets no preview.

**00:43** I review the recipes and save an unpublished menu.

**00:47** Drupal stores two references, so each dish links back to its recipe.

**00:52** On a full Drupal site, I can open the same pair in Drupal Canvas.

**01:01** I’ll switch one to the kitchen view.

**01:06** Each recipe is a block I can move or configure.

**01:12** Back in the browser, four Drupal view modes use the same two recipes.

**01:16** Here’s the guest menu,

**01:18** the cooking instructions,

**01:21** a shopping list,

**01:24** and a print layout.

**01:27** Drupal Views supplies the filters.

**01:31** Set a five-minute prep limit, and four recipes become two.

**01:36** Now watch what happens when I correct the prep time.

**01:40** The toast takes twelve minutes to prepare, instead of three.

**01:44** It stays on the saved menu, but drops out of the ten-minute View.

**01:50** Raise the limit to fifteen, and it’s back.

**01:53** That’s a living answer, without another AI call.

**01:57** OpenUI for Drupal.
