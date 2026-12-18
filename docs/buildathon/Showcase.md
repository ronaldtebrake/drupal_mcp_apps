# OpenUI for Drupal · Living answers

[Watch the two-minute walkthrough](OpenUI-for-Drupal-Extended.mp4) · [Watch the one-minute cut](OpenUI-for-Drupal-Showcase.mp4) · [Try it in your browser](https://ronaldtebrake.github.io/drupal_mcp_apps/)

OpenUI for Drupal renders AI replies with the site’s own components. We set up Drupal’s Umami demo site and connected its recipes to Drupal AI Chatbot. The walkthrough follows a single answer from two recipe cards to an editable Canvas page.

| Scene | Extended · 2:00 | Buildathon · 1:00 |
| --- | --- | --- |
| OpenUI for Drupal and the Umami demo site | 00:00 | — |
| The pasta appears first in Drupal AI Chatbot | 00:09 | 00:03 |
| A follow-up replaces one recipe | 00:14 | 00:13 |
| Review the same pair in the browser | 00:22 | — |
| Translation and access checks | 00:29 | — |
| Save an unpublished menu | 00:38 | 00:19 |
| Guest menu, Kitchen, Shopping list and Print layout | 00:46 | 00:32 |
| Filter recipes with Drupal Views | 01:06 | 00:37 |
| Correct a recipe and compare the menu with the View | 01:11 | 00:43 |
| Change a view mode and move a block in Drupal Canvas | 01:29 | 00:23 |
| The same renderer in Codex | 01:48 | 00:08 |
| Native Drupal features in the renderer | 01:53 | — |

Both MP4s include 1080p video, stereo sound, selectable English captions and chapter markers.

| Cut | Captions | Chapters | Cover |
| --- | --- | --- | --- |
| Buildathon | [WebVTT](OpenUI-for-Drupal-Showcase.en.vtt) | [WebVTT](OpenUI-for-Drupal-Showcase.chapters.vtt) | [Drupal AI Chatbot](OpenUI-for-Drupal-Showcase.jpg) |
| Extended | [WebVTT](OpenUI-for-Drupal-Extended.en.vtt) | [WebVTT](OpenUI-for-Drupal-Extended.chapters.vtt) | [Guest menu](OpenUI-for-Drupal-Extended.jpg) |

## What was recorded

- **Two conversations.** The [Drupal AI Chatbot recording](evidence/Drupal-AI-continuous.mp4) shows the comparison and follow-up. The [Codex recording](evidence/MCP-App-continuous.mp4) shows the Drupal Umami tool, the original composer and a user browsing the MCP App. The two hosts use the same Drupal renderer. The compact OpenUI line in the margin is the sandbox’s compact equivalent of the [recorded assignment](evidence/edit.openui).
- **Full Drupal Canvas editor.** The visual editor runs on a separate local Drupal 11.4.15 site with Canvas 1.14.2. We set up the same menu, node IDs and 12-minute revision there. The editor switches the toast to Kitchen and moves it below the soup. The two sites do not exchange data.
- **Drupal in the browser.** The [sandbox](../sandbox.md) runs its own Drupal installation with PHP and SQLite. The extended cut follows one browser session from the recorded answer through translation, access, the collection, view modes, a real View query and the Canvas draft. The edit trims loading frames. Judges can repeat the steps offline after loading the sandbox.
- **Production.** The opening and closing animation come from the [original film](README.md). The new cuts use English narration generated with ElevenLabs and an original instrumental score, *Kitchen Light*. See the [Umami photo credits](README.md#credits).

## Reproduce the result

1. In the [dinner picker](https://ronaldtebrake.github.io/drupal_mcp_apps/), choose **Find a quicker main**, then **Review these recipes**. Try **Español** and **Restricted**, then return to **English**.
2. Select **Save as draft**, **Review recipes** and **Create draft**. The menu references garlic mushrooms on toast (20) and watercress soup (4).
3. Switch through the four view modes. Tick the mushrooms in **Shopping list**. Return to **Guest menu**.
4. Choose **Edit a recipe**. Change the toast’s prep time from 3 to 12 and save the revision. The toast stays on the menu. Its **In View** value changes to **No**. Raise the limit to **15 min** on the same screen.
5. Choose **Create Canvas page**. Set the toast to **Kitchen**, then choose **Move down**. [Run Drupal Studio with Canvas](../../examples/umami-site/README.md#drupal-studio-and-canvas) to use the full visual editor and its Layers menu.

[Walkthrough checks](../../examples/sandbox/story-smoke.mjs) · [Browser checks](../../examples/sandbox/studio-smoke.mjs) · [Native site checks](../../examples/sandbox/site-smoke.mjs) · [Checksums](SHA256SUMS)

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

**00:00** OpenUI for Drupal renders AI replies with your site’s own components.

**00:05** For this demo, we set up Umami, Drupal’s sample food magazine, and connected its recipes to Drupal AI Chatbot.

**00:11** Here, the chatbot compares pasta and soup.

**00:14** Can we make it quicker?

**00:16** One line swaps the pasta for mushrooms on toast.

**00:20** The soup stays put.

**00:22** Try that same answer in your browser.

**00:24** The conversation is recorded.

**00:26** Drupal runs right here in the tab.

**00:29** Switch to Spanish, and Drupal finds the translation.

**00:33** A reader without access gets no preview.

**00:39** I review the recipes and save an unpublished menu.

**00:43** Drupal stores two references.

**00:46** Guests see a menu.

**00:49** Switch to Kitchen, and you get ingredients and instructions.

**00:54** A field formatter turns the ingredients into a shopping checklist.

**01:00** There’s a print layout, too.

**01:02** Four view modes.

**01:04** Two recipes.

**01:05** Drupal Views finds recipes with ten minutes of prep or less.

**01:09** Both dishes qualify.

**01:11** But the toast actually takes twelve minutes.

**01:14** I’ll correct the recipe and save a new revision.

**01:17** The menu still has both dishes, and now it shows twelve.

**01:21** The toast drops out of the View.

**01:23** Raise the limit to fifteen, and it’s back.

**01:25** That’s a living answer, without another model call.

**01:28** Let’s turn the menu into a Drupal Canvas page.

**01:32** Here’s the full editor, with one block per recipe.

**01:37** I’ll switch just the toast to Kitchen.

**01:40** There’s our twelve-minute prep time.

**01:44** And I’ll move the soup up to serve it first.

**01:48** The same cards work in Codex through an MCP app.

**01:51** That’s OpenUI for Drupal, a renderer built around native Drupal features, from Twig templates and permissions to Views and Canvas.
