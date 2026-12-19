# OpenUI for Drupal

[Drupal.org project](https://www.drupal.org/project/openui) · [Run the checks](../../README.md#verify-the-demo) · [Open the browser sandbox](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [Run the local MCP host](../../README.md#try-it-on-a-live-drupal-site)

## Living answers in Drupal

[Watch the two-minute walkthrough](OpenUI-for-Drupal-Extended.mp4) · [Try the same menu](https://ronaldtebrake.github.io/drupal_mcp_apps/) · [One-minute showcase](OpenUI-for-Drupal-Showcase.mp4) · [Chapters, captions and recording notes](Showcase.md)

OpenUI for Drupal renders AI replies with the site’s own components. We connected Drupal AI Chatbot to Umami’s recipes. Ask for a quicker main and watch one OpenUI edit replace the pasta with mushrooms on toast. The soup stays in place.

**Chapter 1 · Try the demo.** WebAssembly runs PHP, Drupal 11 and SQLite in the tab. The AI replies are prerecorded. Drupal renders each card live. In [the walkthrough](../sandbox.md#follow-the-walkthrough), select **Restricted reader** to see Drupal check a second account. Switch back to **Editor · English**, explore the component browser and choose **Plan these dishes**. A Drupal View returns four recipes at ten minutes and two at five. Each bar in the chart shows one recipe’s prep time.

Review the pair and confirm a draft. OpenUI renders both recipes in four Drupal view modes. Correct the toast’s prep time from 3 to 12 minutes. The menu shows the new time. Select **View matches** and only the soup appears. Raise the limit to **15 min** and the toast returns. Choose **All dishes** and create a Canvas draft.

**Chapter 2 · See it in Drupal.** The full Canvas editor opens at **00:38** in the showcase and **01:24** in the walkthrough. We set up the same menu and revision on a separate Drupal site. After the editor, see the original reply in Drupal AI Chatbot. In Codex, an MCP app uses the same OpenUI renderer to display Drupal cards. Mark the pasta as a favourite. Four clicks on **Next recipe** bring it back with its red heart still selected. The soup stays in place throughout.

## Renderer compatibility

[Try the component browser](https://ronaldtebrake.github.io/drupal_mcp_apps/?component=ImageGallery#compatibility) at **00:13** in the showcase or **00:24** in the walkthrough. Switch from **ImageGallery** to **Table** and select **Toast first**. Compare the OpenUI source with the live Twig output. The browser covers **82 standard OpenUI calls**. The build separately checks **74 installed Drupal components**.

[Meal planner](https://ronaldtebrake.github.io/drupal_mcp_apps/#live) brings together the 14 common calls in the [OpenUI syntax guide](https://www.openui.com/docs/openui-lang/syntax). The live Drupal adapter passes **12/12 interaction cases** and **59/59 program and validation cases** in the pinned OpenUI 1.0 suite. These checks use the upstream fixture library and simulated tools.

[Compare the coverage measures and reproduce the tests](../compatibility.md) · [Configure live Drupal AI Chatbot](#install-on-drupal)

## Original film · From a component to a conversation · 1 minute 59.6 seconds

OpenUI brings Drupal’s native components into AI conversations, both on your website and beyond. With OpenUI, the same components can appear in your website’s chatbot and in AI clients that support MCP Apps.

[Download the 1080p film](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Buildathon.mp4) with English subtitles and chapter markers. This directory also includes the [WebM](OpenUI-for-Drupal-Buildathon.webm), [captions](OpenUI-for-Drupal-Buildathon.en.vtt), [chapter list](OpenUI-for-Drupal-Buildathon.chapters.vtt), [cover](OpenUI-for-Drupal-Buildathon.jpg) and [transcript](Transcript.md).

[Download the 17-second teaser](https://raw.githubusercontent.com/ronaldtebrake/drupal_mcp_apps/main/docs/buildathon/OpenUI-for-Drupal-Teaser.mp4) with the two opening lines and the project link. Separate [teaser captions](OpenUI-for-Drupal-Teaser.en.vtt) are included for publishing.

[Listen to the first 27 seconds](OpenUI-for-Drupal-intro.m4a). For a quick look, [watch the 35-second follow-up sequence](ToAssistant-in-Drupal.mp4). It runs from 00:27.40 to 01:02.40 in the full film. To see the original conversations without narration, watch the [Drupal AI Chatbot take](evidence/Drupal-AI-continuous.mp4) or the [MCP App take](evidence/MCP-App-continuous.mp4).

Both conversations use [the Drupal renderer](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/ui/renderer.js) and the Umami `card` view mode. In the first one, a click sends a new message. In the second, a click selects from choices already in the reply.

## Try the film’s interactions without an API key

[**Open the dinner picker**](https://ronaldtebrake.github.io/drupal_mcp_apps/). The [browser sandbox](../sandbox.md) combines the two conversations from the film in one continuous exercise.

1. **Streaming (00:24–00:33).** The pasta appears before the soup. Choose **Pause on first card** during loading to inspect the partial OpenUI Lang program, or let the reply finish automatically.
2. **Follow-up and incremental edit (00:38–00:53).** Favourite both cards and click **Find a quicker main**. The sandbox receives the question through `@ToAssistant` and applies the recorded reply’s one-line edit. The soup stays mounted with its heart.
3. **Local state (01:26–01:36).** The sandbox attaches the MCP App’s picker controls to the edited pair. Click **Show ingredients** and **Next recipe**. The pasta returns with its heart. Inspect `$index` and `$expanded` to see what `@Set` changed.

The film shows the original chatbot and MCP App sessions. The sandbox renders both recorded replies in Drupal and includes the quicker main alongside the four mains from the MCP App. No live model or MCP server is needed.

## Follow the implementation

| Film | In the demo | How it works |
| --- | --- | --- |
| 00:06 | On the website and in an AI client | The same Drupal recipe cards appear in the website’s chatbot and an MCP App. The client must support MCP Apps to display the interactive result inline. |
| 00:13 | Drupal AI Assistant settings | The site builder selects a component library. This assistant also has follow-ups and incremental editing enabled. The [library](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_ai/README.md) shapes generated instructions and limits the previews allowed for this assistant. |
| 00:17 | One answer contains text and a layout | The chatbot displays the text. The renderer reads the [OpenUI Lang block](evidence/first.openui). The page contains a layout called `pair` and a button called `ask`. |
| 00:24 | The layout starts streaming | [Drupal content bindings](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_content/src/ContentBinding.php) map `openui_content:columns` to `layout_twocol`. The browser requests the layout, then one card, then both. |
| 00:33 | The first card appears, followed by the pair | Drupal checks access and uses the configured `card` view mode and Twig template. |
| 00:38 | **Ask AI — Find a quicker main** | After the first reply finishes, the [chatbot adapter](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_ai/js/preview.js) offers an OpenUI button in the toolbar alongside the rendered cards. The control lives outside the preview iframe. |
| 00:46 | A new user message appears in the same conversation | The [DeepChat integration](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_ai/js/replies.js) submits the exact visible question once. Chat history includes the first user request and assistant reply. |
| 00:53 | One card changes | The reply contains [one assignment](evidence/edit.openui) for `main`. The [adapter](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/ui/patch.js) calls `mergeStatements` from `@openuidev/lang-core`. Drupal validates and renders both cards again. The [viewer](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/ui/preview-frame.js) replaces the changed column while the other card stays mounted. |
| 01:03 | The original question in an AI client | The recording starts before the user presses Send. The assistant replies in the conversation and the client calls Drupal. |
| 01:19 | **Used Drupal Umami integration** | The client shows the **Render Drupal components** tool and loads the cards. The [MCP App](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_mcp/ui/viewer.js#L88-90) uses the same renderer with a different transport. |
| 01:26 | Local state with `@Set` | [The viewer](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/ui/interactions.js) switches layouts and toggles details. It can [request new markup from Drupal over MCP](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/ui/mcp.js) without another model turn. |
| 01:36 | Drupal field display | Drupal checks field access and uses the configured formatter. This demo binds `field_ingredients` in the `full` view mode. |
| 01:41 | The two interfaces appear side by side | Both cards use `openui_content:entity` and the `card` view mode. The site can reuse its template across hosts. Each host controls its surrounding interface. |

## What the two cards share

[View the side-by-side comparison from the film](OpenUI-card-comparison.png).

Both Drupal sites use the Umami theme. The `node.recipe.card` display selects the difficulty and image fields. The theme’s `node--card.html.twig` template embeds the `umami:card` component. OpenUI Lang requests this display through `openui_content:entity` with `view_mode` set to `card`.

On both sites the separate Umami demo module attaches its `openui_umami/columns` library to the two-column layout. Its CSS puts the image first. Its Drupal behaviour adds the favourite button and remembers selections for the lifetime of that preview. The heart is specific to the demo. Favourites stay local to each preview, so selecting one in the MCP App does not change the Drupal chat.

The [display comparison](evidence/card-display.json) records the active display settings and file hashes on the two local sites. The [browser checks](evidence/recording.json) show the Drupal `node--view-mode-card` class, image position, equal card heights and one heart on each card before and after the edit. The MCP App recording shows the delivered cards. Its tool arguments remain collapsed.

## The three operations

**Continue the conversation.** In the filmed Drupal AI Chatbot session the [first response](evidence/first.openui) includes this button. The renderer requires the visible label to match the message. The prefix **Ask AI** identifies the action and stays in the toolbar. Clicking consumes the control. A new model request follows.

```text
ask = Button("Find a quicker main", @ToAssistant("Find a quicker main"))
```

**Edit the existing preview.** The second response includes one complete replacement. [OpenUI incremental editing](https://www.openui.com/docs/openui-lang/incremental-editing) updates the named statement. The root, layout, second card and button declaration remain in the program. The button stays expired.

```text
main = DrupalComponent("openui_content:entity", {"entity_type":"node","entity_id":"20","view_mode":"card"}, {})
```

**Explore the existing answer.** In the MCP App recording, [reactive state](https://www.openui.com/docs/openui-lang/reactive-state) selects a layout and toggles details. The first expression cycles through four layouts, starting at index zero. The second toggles the matching details. The margin illustrates those values in sync with the recording. The heart uses a separate behavior supplied by the demo site.

```text
@Set($index, ($index + 1) % 4)
@Set($expanded, !$expanded)
```

## Run the recorded example

Follow the [checkout instructions](../../README.md#verify-the-demo) to place the matching Drupal renderer alongside this repository. From the root of `drupal_mcp_apps`, run the check with Node.js 22 or later. No npm dependencies, database or credentials are needed.

```sh
npm run verify
```

To use a different checkout path, run `npm run verify -- /path/to/openui`. A mismatched renderer checksum fails before the module is loaded.

The check compares the stored display snapshots and checks the recorded layout for both cards. It then uses the shipped browser renderer to parse the streaming program and trigger the action. It tries the expired control again to check that the question reached the host callback only once. It then applies the recorded edit with `renderer.patch()`. It compares all four resulting compositions with the recorded requests. The transport records compositions locally. The recording shows the browser result. The request data and DOM checks are in [recording.json](evidence/recording.json).

The last test runs the [MCP dinner picker](../../examples/umami-codex/browser/picker.mjs) against a separate sample catalog. It exercises `@Set` for four mains, the matching ingredients, wraparound and the absence of another chat message. For Drupal rendering in the browser, [try the sandbox](https://ronaldtebrake.github.io/drupal_mcp_apps/). To run the MCP transport too, [start the local MCP App](../../README.md#try-it-on-a-live-drupal-site).

## Install on Drupal

For a live Drupal AI Chatbot, use a separate Drupal 11.4+ site with PHP 8.3+, Drush 13.7+ and a model provider. The key-free judge installer deliberately omits Drupal AI. Install the development branch. If your Composer repositories already list `drupal/openui`, skip the first command.

```sh
composer config repositories.openui vcs https://git.drupalcode.org/project/openui.git
composer require 'drupal/openui:1.0.x-dev' 'drupal/ai:~1.5.3'
vendor/bin/drush en openui openui_ai openui_content ai_assistant_api -y
vendor/bin/drush cr
vendor/bin/drush openui:doctor
```

For the look in the film, use the Umami demo profile and make [openui_umami](../../modules/openui_umami/README.md) available under `web/modules/custom`. Enable it with `vendor/bin/drush en openui_umami -y` to attach the demo styles and favourite behaviour. A fresh install adds recipe bindings if there is no existing recipe policy. For another theme, use your own content and view modes.

1. Set up an AI provider and the AI Assistant API processor in the standard DeepChat block. Enable streaming on the block and the assistant processor for the first-card effect.
2. Choose a chat memory plugin under **Advanced → Allow History** in the assistant. Under **OpenUI**, enable **Generate OpenUI instructions**, **Enable follow-up and link buttons** and **Enable incremental editing**. Follow-ups and editing are opt-in features. Select a library with the required components.
3. Grant trusted authenticated users **Access DeepChat API**, **Use the OpenUI renderer** and **Render configured content through OpenUI**. Configure [allowed view modes](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_content/README.md). The recorded site uses the recipe bundle and card view mode. Supply the assistant with accessible IDs from your own site. The three IDs in this recording are local to the recorded site.
4. Ask for a comparison with an OpenUI follow-up button. Click it after the first answer finishes. This sends a normal user message and incurs the usual provider usage. Complete previews begin with `root = Page(...)`. An edit uses an `openui-lang` fence with only changed component assignments. Drupal waits for a successful end of the reply, checks the selected tree again and keeps the previous preview on rejection. A new complete program is required for changing the root, state or actions. A page reload ends the live preview.

See the [chat setup](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/modules/openui_ai/README.md), [language coverage](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/docs/coverage.md), [OpenUI incremental editing guide](https://www.openui.com/docs/openui-lang/incremental-editing) and [MCP viewer installation](https://git.drupalcode.org/project/openui/-/blob/00cedb603278e4078483b56a0f4c5031adf5a3d1/docs/integration.md#mcp-adapter). The optional MCP viewer has its own build step. The Drupal AI Chatbot integration works independently.

## Recording notes

### Drupal AI Chatbot

The [complete 55.08-second Drupal take](evidence/Drupal-AI-continuous.mp4) is a silent transcode of one browser recording. The film uses the section from 00:04.00 through 00:49.80, continuously and at its original speed. Add 13 seconds to the recording time to locate the same frame in the film. The settings panel at 00:13 is a separate capture from that assistant’s configuration.

| Drupal take | Film | Visible event |
| --- | --- | --- |
| 00:20.48 | 00:33.48 | First card |
| 00:21.04 | 00:34.04 | Both cards and follow-up control |
| 00:33.04 | 00:46.04 | Follow-up text in the same chat |
| 00:39.56 | 00:52.56 | Replacement image visible |

The chatbot ran on an isolated copy of the demo site with the same Umami demo library and pasta title as the MCP site. A browser script entered the first question and clicked the real button. Both HTTP requests went through the Drupal AI Chatbot to a local Llama 3 8B Instruct model. The [assistant instructions](evidence/assistant.txt) included the comparison and follow-up formats. The [output grammar](evidence/model.gbnf) allowed a full comparison with a prescribed follow-up label or an edit to either card on [both calls](evidence/grammar-log.jsonl). The three available Drupal records gave the model one quicker alternative. Those inputs were specific to this demo.

The [recorded browser checks](evidence/recording.json) include the pointer and click events, both turns, the model’s history roles, preview requests and element identity checks. Browser event times and video frame times come from separate clocks. The chat stayed open without scrolling. As the one-use button disappeared, the toolbar became 16 pixels shorter. The preview iframe, its document, the soup article and its favourite button stayed mounted. If styles, settings or scripts differ, the viewer can reload the preview.

### The Drupal MCP App in an AI client

The [complete MCP App recording](evidence/MCP-App-continuous.mp4) preserves the timing of all 1,424 frames, cropped to the conversation. The film uses 00:00.60 through 00:39.00 of that recording in one continuous shot at normal speed. It starts at 01:02.80 in the film. The framing follows the chat as it scrolls.

The user entered this question in the AI client.

> I'm making watercress soup for starters tonight. I was thinking of a pasta bake for the main, but I'm open to other ideas. Can you show me four options I can browse through, check the ingredients and favourite the ones I like? Keep the soup alongside so I can see how they pair.

At 01:19 a blue outline draws attention to the integration status that the client displays below the reply. The recording shows the tool name and its result. The tool arguments remain collapsed. The implementation notes on the left explain the interaction separately.

### Presentation

The [chatbot excerpt](chatbot.webp) and [MCP App excerpt](picker.webp) in the repository README are silent loops from 00:42–00:56 and 01:24–01:40.8 of the finished film. They run at the original speed, sampled at 10 frames per second.

The introduction and conclusion show stills from the two recordings side by side, before the first favourite selection. The left frame is from 00:25.00 in the Drupal take and the right frame is from 00:21.76 in the MCP App take. The finished film adds framing, explanatory diagrams, highlights, music and an English voiceover generated with ElevenLabs. The Drupal module contains the reusable renderer and adapters. The demo recipes, recording setup and film are separate.

## Credits

The recipe photos are by Keith Jay from [Drupal Umami](https://git.drupalcode.org/project/drupal/-/blob/11.x/core/profiles/demo_umami/modules/demo_umami_content/default_content/LICENCE.txt). Umami crops the images for cards. The film and screenshots resize and frame those cards. The photographs and their adaptations retain [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The recordings feature the pasta bake, watercress soup, mushrooms, quiche, pizza and Thai green curry.

See the [source programs and recordings](evidence/) and [checksums](SHA256SUMS). To check the files in a clone, run `shasum -a 256 -c SHA256SUMS` from this directory.
