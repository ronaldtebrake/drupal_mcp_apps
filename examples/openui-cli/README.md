# Official OpenUI CLI → native Drupal renderer

This application started from a real `@openuidev/cli` **0.6.4** `create` scaffold with the **Vercel AI SDK** backend. It replaces the scaffold's stock component library and cloud conversation UI with the standalone Drupal renderer. Commerce and MCP are not required.

The scaffold can be reproduced with:

```sh
npx @openuidev/cli@0.6.4 create drupal-compat-check --backend-framework vercel-ai-sdk --no-install --no-immediate --no-interactive --no-skill
```

This consumer keeps Next.js, the AI SDK and the OpenUI Gateway path. Next.js was updated from the scaffold's 16.3.0 to 16.5.1, and Zod to 4.6.7, to address reported dependency advisories. Versions are locked in `package-lock.json`.

## Run locally

1. Install the [standalone renderer and this checkout’s sample components](../../docs/openui.md#use-an-existing-site) in a local Drupal site. Enable Basic Authentication with them.

   ```sh
   drush en openui openui_examples basic_auth -y
   ```

2. Create a dedicated, active Drupal demo account and grant it **Use the OpenUI renderer**. The permission's machine name remains `use mcp apps composer`. Use a separate account, not the site administrator.
3. From this directory:

   ```sh
   npm ci
   cp .env.example .env.local
   ```

4. Set `DRUPAL_BASE_URL`, `DRUPAL_USERNAME` and `DRUPAL_PASSWORD` in `.env.local`. For HTTP, the Drupal address must be a literal loopback address, such as `http://127.0.0.1:8898`. HTTPS is also supported. Include a subdirectory in the base URL if Drupal is installed there.
5. Run `npm run dev`, then open `http://127.0.0.1:3000`.

The **Play recorded stream** button needs no model key. It sends a labelled, deterministic OpenUI source stream through the real renderer and Drupal endpoint. The illustrative content comes from `src/lib/recorded-source.mjs`; it is not presented as live model output. Drupal still renders every preview, including its original component JavaScript and styles.

For **Generate live**, set `THESYS_API_KEY` and an `OPENUI_MODEL` available to your OpenUI Gateway account, then restart Next.js. The server calls the Gateway through the AI SDK. No live model call is made unless you select Generate live.

## Integration points

- `src/lib/library.ts` reexports `library` and `promptOptions` from `@drupal/openui/spec`. The actual CLI command `npm run generate` produces `src/generated/spec.json` before development and production builds.
- `/api/chat` discovers Drupal's supported component catalog, combines it with the generated library spec, and streams model text from the OpenUI Gateway. `src/lib/generation.server.mjs` owns that path. Gateway credentials stay on the server.
- `src/lib/consume-stream.mjs` accumulates UTF-8 text, uses the official `parseMessage` reader to extract the current content section, and sends each source snapshot to `createDrupalRenderer().update()`. It handles split message markers and replacement content after a retry; context and attributes never reach the renderer or become instructions. The entire wire message remains limited to 65536 bytes. It sends a strict final update when the stream ends. The source must pass the shared static parser before Drupal renders it; the parser also handles fenced OpenUI source.
- `src/components/renderer-demo.jsx` uses `createDrupalRenderer` and `createHttpTransport` from `@drupal/openui/renderer`, then displays native HTML in an opaque sandboxed iframe. Each run gets a new renderer. Stop cancels the source and renderer while retaining the last successful preview.
- `/api/drupal` forwards only `start`, `preview` and `asset` to the fixed `/openui/render` endpoint. The proxy uses a dedicated server-side Drupal account. It rejects external Host headers, cross-origin browser requests, unknown operations, extra arguments and oversized bodies. Redirects are disabled so credentials cannot follow a redirect to another origin.

Cloud prompt options preserve additional rules but do not forward the `toolCalls` and `bindings` flags. The module's parser and Drupal's component schema validation enforce the static subset. The model's prompt is guidance, not the validation boundary.

## Local-only scope

Both `npm run dev` and `npm start` bind to `127.0.0.1`. This example uses one dedicated Drupal account for one local operator. Do not expose it through a public tunnel or reverse proxy. A shared application needs its own user authentication and per-user authorization to Drupal; copying this demo proxy into a public application would share its account's access.

The `@drupal/openui` dependency is `file:../../../drupal_openui`. `.npmrc` sets `install-links=true` so npm copies the package instead of creating a recursive symlink inside Drupal's module tree. After changing the module's renderer source, reinstall that local package before testing this example.

## Verify

```sh
npm run generate
npm run typecheck
npm test
npm run build
```

The tests exercise the live-generation path with a mocked model boundary, the real generated spec and keyed Drupal catalog, proxy restrictions, cancellation, UTF-8 boundaries, and a recorded stream through the public renderer. They prove that a preview can appear before the final source and that Query/Mutation input does not reach native rendering. The automated transport fixture does not replace a real Drupal browser check; the recorded button provides that check without a model key.
