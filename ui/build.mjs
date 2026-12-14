import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The Drupal block and MCP App share the Umami styles and artwork.
const presentation = resolve(root, 'modules/openui_umami/ui');
const inputs = [];
const artwork = {
  'dm.woff2': 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'fraunces.woff2': 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
  'fraunces-i.woff2': 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2',
  'tomatoes.webp': 'modules/openui_umami/ui/tomatoes.webp',
};
for (const [module, name] of [['openui_umami', 'ask'], ['openui_umami_mcp', 'umami']]) {
  const app = module === 'openui_umami_mcp';
  const source = resolve(root, 'modules', module, 'ui');
  const output = resolve(root, 'modules', module, 'dist');
  await mkdir(output, { recursive: true });
  const result = await build({
    absWorkingDir: root, entryPoints: [resolve(source, name + '.js')],
    bundle: true, format: 'iife', minify: true, target: 'es2022', write: false,
    metafile: true, legalComments: 'inline',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  inputs.push(...Object.keys(result.metafile.inputs));
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  new Script(js);
  let css = await readFile(resolve(presentation, 'ask.css'), 'utf8');
  for (const [file, input] of Object.entries(artwork)) {
    inputs.push(input);
    const bytes = await readFile(resolve(root, input));
    const mime = file.endsWith('.woff2') ? 'font/woff2' : 'image/webp';
    if (app) {
      css = css.replace('url(' + file + ')', 'url(data:' + mime + ';base64,' + bytes.toString('base64') + ')');
    }
    else if (file.endsWith('.woff2')) await writeFile(resolve(output, file), bytes);
    else css = css.replace('url(' + file + ')', 'url(../ui/' + file + ')');
  }
  if (!app) {
    // The Drupal block attaches ordinary libraries inside the installed theme.
    // MCP keeps the self-contained document built from the shared presentation.
    await writeFile(resolve(output, name + '.js'), js.trimEnd() + '\n');
    await writeFile(resolve(output, name + '.css'), css);
    console.log(module + ': Drupal library, ' + Math.round(Buffer.byteLength(js) / 1024) + ' KiB JS');
    continue;
  }
  const template = await readFile(resolve(presentation, name + '.html'), 'utf8');
  const html = template.replace('<!-- APP_STYLE -->', () => '<style>' + css + '</style>')
    .replace('<!-- APP_SCRIPT -->', () => '<script id="app-script">' + js + '</script>');
  await writeFile(resolve(output, name + '.html'), html.trimEnd() + '\n');
  console.log(module + ': ' + Math.round(Buffer.byteLength(html) / 1024) + ' KiB');
}

const packages = [...new Set(inputs.filter((path) => path.includes('node_modules/')).map((path) => {
  const parts = path.split('node_modules/').pop().split('/');
  return parts[0].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0];
}))].sort();
let notices = '# Bundled frontend notices\n\nGenerated from bundled scripts and fonts. The Drupal module code has its own GPL-2.0-or-later license.\n';
for (const name of packages) {
  const path = resolve(root, 'node_modules', name);
  const pkg = JSON.parse(await readFile(resolve(path, 'package.json'), 'utf8'));
  const license = (await readdir(path)).find((file) => /^licen[cs]e(?:\.|$)/i.test(file));
  if (!license) throw new Error('Missing bundled license notice: ' + name);
  notices += '\n## ' + name + ' ' + pkg.version + '\n\n```text\n' + (await readFile(resolve(path, license), 'utf8')).trim().replace(/[ \t]+$/gm, '') + '\n```\n';
}
await writeFile(resolve(root, 'THIRD_PARTY_NOTICES.md'), notices);
console.log('Built the Umami website and MCP App bundles.');
