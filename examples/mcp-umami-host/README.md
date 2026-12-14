# Local MCP Apps host

[Start the demo](../umami-site/README.md). The host uses the official MCP
Client, AppBridge and App APIs to open the resource served by Drupal.

## With an agent

Use **Connect agent** to copy the Streamable HTTP endpoint
`http://127.0.0.1:8921/mcp` and send this request to a local MCP client.

> Which two mains can I cook for four in 30 minutes or less? Use
> openui_umami_catalog. Write OpenUI Lang for two matching recipes with prep
> times, then call openui_umami_open with your program and my question.

The agent’s model picks recipes and writes the source. Compatible hosts
display the app inline. An MCP client without an inline view gets a one-use
local preview URL. Its ticket expires after ten minutes. The host keeps up to
16 answers in memory. The link opens the completed answer.

## Live local generation

This optional path uses an instruction-tuned GGUF file you already have.
The recorded demo used Llama 3 8B on Apple silicon. Use a recent model file
with its matching tokenizer. Leave the stock demo running. From a second
terminal at the repository root, install the optional runtime locally
and start another host on a free loopback port.

```sh
npm install --prefix examples/mcp-umami-host --no-save --package-lock=false --ignore-scripts node-llama-cpp@3.22.4
PORT=8922 node examples/mcp-umami-host/server.mjs \
  --fixture /tmp/openui-judge/private/demo-credentials.json \
  --gguf /absolute/path/to/your-model.gguf
```

Open [the model host](http://127.0.0.1:8922/) and select **Ask local model**.
The opening cards are the prewritten example. On submit, the host reads
the Drupal catalog and streams model output as cumulative MCP Apps tool
arguments. **Replay source** replays the completed answer. **Ask again**
starts a new generation. Use **Stop generation** to cancel it.

This is a constrained two-recipe comparison. The [model prompt and grammar](local-model.mjs)
give the model an example, a fixed switch syntax, available IDs and allowed
strings. The host checks both layouts, two distinct cards and six matching
fields before accepting a complete answer. Drupal independently validates
each preview. Models can still pick unsuitable recipes or return an invalid
program. Try naming both dishes. The runtime needs a supported prebuilt
binary and enough memory for the model. It runs one comparison at a time
with a two-minute limit. No model is downloaded by the host.

## Without an agent

**Try OpenUI** builds editable source from the current catalog. The host sends
cumulative source through `sendToolInputPartial`, followed by final input and
result. This is labelled playback. Compare with **MCP Apps → Test final results
only**. The prewritten opening example has its own replay control.

**Get prompt for another model** uses OpenUI’s `library.prompt()` with the
[same definitions](https://git.drupalcode.org/project/openui/-/blob/1.0.x/ui/spec.js) as the Drupal renderer. Copying is
optional. The button makes no external model request.

With the host running, run the key-free integration test from the checkout.

```sh
node examples/mcp-umami-host/test-agent.mjs
node examples/mcp-umami-host/measure-stream.mjs --assert
```

The test uses the real Drupal MCP endpoint and an in-memory SDK app bridge.
It checks both partial and result-only delivery, native cards and fields,
assets, the preview link and zero generation calls. Set `UMAMI_HOST_URL` to
override the local `/mcp` endpoint.

## Existing local Drupal site

Install the [Umami MCP adapter](../../modules/openui_umami_mcp/README.md).
Use `npm ci` in this checkout and run

```sh
node examples/mcp-umami-host/server.mjs --fixture /tmp/openui-judge/private/demo-credentials.json
```

Here `--fixture` selects a private JSON file with `base_url`, `username` and
`password`. Alternatively use `DRUPAL_BASE_URL`, `DRUPAL_USERNAME` and
`DRUPAL_PASSWORD`. `PORT` changes the host port. Use a limited account. The
host keeps its Drupal cookie server-side and only forwards the Umami methods
and app resource. Keep it on loopback. Never publish or tunnel this proxy.

## Optional Drupal AI

The host blocks generation by default. To test a configured Drupal AI
provider, explicitly add `--drupal-ai` to the manual server command. The
app can then request generation and receive `notifications/progress`.

For transport tests without model calls, use a separate isolated stock Umami
site with `openui_umami_test` from `modules/openui_umami/tests/modules`, provider
`openui_umami_fixture`, and model `fixture`. Enable test extension discovery only
there. The UI explicitly labels this **Test provider · no model call**. Its
test-only `openui_umami_test.delay_us` state can be set to `100000` to make
partial rendering observable. Never enable the test provider on the primary
demo or present its output as live model evidence.

With that isolated fixture site behind the host, run:

```sh
node examples/mcp-umami-host/test-protocol.mjs
```

The test checks actual Drupal HTTP, MCP, official AppBridge/App, stock recipe
cards and assets, canonical recipe navigation, rendering before the comparison
source completes, and the final-only fallback. It refuses a real provider by
default. To make **one real comparison request** against a configured provider:

```sh
node examples/mcp-umami-host/test-protocol.mjs --live
```

`--live` rejects the deterministic provider. `UMAMI_HOST_URL` can select another
local `/mcp` endpoint. A short response may finish before a native preview is
ready; the progressive-rendering assertion requires an actual preview before
the full source, not merely before a delayed tool result.
