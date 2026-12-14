// Show actual Codex events without dumping full MCP results or session details.
import { createInterface } from 'node:readline';
const origin = process.argv[2];
const text = s => String(s).replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim();
const seen = new Set();
let preview = '';
for await (const line of createInterface({input: process.stdin})) {
  if (!line.trim()) continue;
  const { type, item } = JSON.parse(line);
  if (type !== 'item.completed') continue;
  if (item.type === 'mcp_tool_call' && item.server === 'umami') {
    if (item.status !== 'completed' || item.result?.is_error || item.result?.isError) continue;
    const { tool, result, arguments: args } = item;
    if (tool === 'openui_umami_catalog') {
      const recipes = (result.structured_content ?? result.structuredContent)?.recipes;
      if (!recipes?.length) continue;
      seen.add(tool);
      console.log('✓ openui_umami_catalog  ·  %d Drupal recipes', recipes.length);
    }
    if (tool === 'openui_umami_open' && seen.has('openui_umami_catalog') && args?.program?.trim()) {
      seen.add(tool);
      console.log('✓ openui_umami_open     ·  %d bytes of OpenUI Lang', Buffer.byteLength(args.program));
      for (const part of result.content ?? []) {
        const link = part.text?.match(/http:\/\/127\.0\.0\.1:\d+\/#answer=[0-9a-f]{48}\b/)?.[0];
        if (link && new URL(link).origin === origin) preview = link;
      }
    }
  }
  if (item.type === 'agent_message' && item.phase !== 'commentary') {
    const summary = text(item.text).replace(/\[.*?\]\(http\S+\)|https?:\/\/\S+|\*\*/g, '').trim();
    if (summary) console.log('%s', summary);
  }
}
if (!preview || !seen.has('openui_umami_open')) {
  console.error('No agent-generated preview was returned. Check the local MCP host and Codex sign-in.');
  process.exitCode = 1;
}
else {
  console.log('\nOpen this link once within ten minutes on this computer.\n%s', preview);
}
