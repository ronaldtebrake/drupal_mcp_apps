# OpenUI for Drupal · editorial recording plan

This is a proposal for a separate editorial demo. The [finished Buildathon film](buildathon/README.md) uses Drupal Umami.

## A 75-second story

Show one question turning into an answer made of the site's own components.
Keep the Drupal theme visible and use the same content across shots. Use
an account with permission to view only the records shown on screen.

| Time | Picture and action | What the viewer learns |
| --- | --- | --- |
| 0–10 s | Show an article teaser on Drupal, then the same teaser in the component gallery. Inspect its ID, props and slots. | The site already owns the visual design. |
| 10–21 s | Open the editorial assistant's component library. Select its permitted cards and view the generated instructions. | Drupal tells the model which components it can use and enforces the selection. |
| 21–36 s | Ask which articles are missing a lead image. Let a count appear, followed by two teasers with actual titles. | The model chooses a layout. Drupal loads and renders accessible content. |
| 36–47 s | Highlight the first panel in the playground. Change the second top-level panel and keep the first in view. | Unchanged components retain local state. Use the same theme and assets for both previews. |
| 47–60 s | Switch between the summary and the list with a local button. Show a separate completed answer with a visible follow-up question and click it. | A switch needs no new model call. A follow-up starts a new turn only after a click. |
| 60–69 s | Open a Drupal-approved article link from the next answer. Match its title and image to the earlier teaser. | Users can navigate to the original content. |
| 69–75 s | End on the Drupal project page and installation guide. | The Drupal module works without the playground or MCP viewer. |

## Prepare the recording

- Install the current `1.0.x` module and enable only the integrations used
  in the recording. Run `drush openui:doctor` and inspect the actual component
  IDs using `drush openui:catalog`. Match the assistant's named library to
  the test content. Reload the chat page after changing its configuration.
- Use the companion `openui_playground` and `openui_examples` for the
  [gallery and saved replays](../modules/openui_playground/README.md).
  Store only public sample data. Saved source stays in this browser tab.
  Label a simulated stream **Replay** on screen. For state retention, use
  two independent top-level components, not two slots under one parent.
- Configure `openui_content` for the article bundle, allowed fields and
  teaser view mode. Supply real counts through a read-only tool or provide
  a known dataset in the question. The renderer does not run queries.
- For DeepChat, enable generated instructions and streaming with a compatible
  provider. Enable switches, opt into follow-up and link buttons and use an
  assistant with chat history. Use one button per answer. Use same-site
  canonical links from the current preview. Hide tokens and private content.
- For a reproducible backup, use the [Umami comparison](showcase.md). The
  recipe and Commerce examples belong to this repository.

## Additional clips to capture

| Topic | What to record | Important distinction |
| --- | --- | --- |
| Permissions | Load the same dashboard as two users. Remove access to one field and repeat. | Use real accounts and access checks. |
| BigPipe | Show a shared page, then the current user's tasks from a site-defined lazy fragment. Check the HTML response for the replacement. | Drupal page delivery is separate from the chatbot's JSON preview updates. |
| Correction | Supply a misspelled prop. Show the correction hint and user-initiated retry. | Display the approved hint and avoid raw error details. |
| Drush | Export the editorial library as JSON and show its generated prompt. | No model calls are needed for discovery or prompt generation. |
| Codex over MCP | Ask the connected agent to discover the installed SDCs and describe the allowed choices. | A visual MCP App needs a compatible host and a separate viewer build. |
| Incremental edits | Replace one named statement in an existing composition, leaving the others intact. | Show the statement diff and the resulting Drupal preview. |
| Channels experiment | Show the same facts in a Slack Block Kit preview beside the Drupal output. | Label this as a companion experiment. Platform-native cards use their own design. |

See the [Drupal feature checklist](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/drupal-org.md)
and [renderer guide](https://git.drupalcode.org/project/openui/-/blob/1.0.x/docs/integration.md)
for the current scope. Keep any directory listing claim out of the recording
until the card is visible upstream.
