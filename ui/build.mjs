import { build } from 'esbuild';
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const commerce = resolve(root, 'modules/mcp_apps_commerce_demo');
await mkdir(resolve(commerce, 'dist'), { recursive: true });
const shop = await build({ entryPoints: [resolve(commerce, 'ui/shop.jsx')], bundle: true, format: 'iife', minify: true, target: 'es2022', write: false, metafile: true, legalComments: 'inline', define: { 'process.env.NODE_ENV': '"production"' } });
const shopJs = shop.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
new Script(shopJs);
const shopTemplate = await readFile(resolve(commerce, 'ui/shop.html'), 'utf8'), shopCss = await readFile(resolve(commerce, 'ui/shop.css'), 'utf8');
await writeFile(resolve(commerce, 'dist/shop.html'), shopTemplate.replace('<!-- APP_STYLE -->', () => '<style>' + shopCss + '</style>').replace('<!-- APP_SCRIPT -->', () => '<script id="app-script">' + shopJs + '</script>').trimEnd() + '\n');
const website = await build({ entryPoints: [resolve(commerce, 'ui/website.js')], bundle: true, format: 'iife', minify: true, target: 'es2022', write: false, metafile: true, legalComments: 'inline' });
new Script(website.outputFiles[0].text);
await writeFile(resolve(commerce, 'dist/website.js'), website.outputFiles[0].text);

// Include the OpenUI consumers and all bundled font licenses.
const inputs = [shop, website].flatMap(bundle => Object.keys(bundle.metafile.inputs));
const artwork = {
  'dm.woff2': 'node_modules/@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2',
  'fraunces.woff2': 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2',
  'fraunces-i.woff2': 'node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-italic.woff2',
  'tomatoes.webp': 'modules/openui_umami/ui/tomatoes.webp',
};
for (const [module, name, extension, shared] of [
  ['openui_playground', 'playground', 'jsx'],
  ['openui_umami', 'ask', 'js'],
  ['openui_umami_mcp', 'umami', 'js', 'openui_umami'],
]) {
  const source = resolve(root, 'modules', module, 'ui');
  const presentation = shared ? resolve(root, 'modules', shared, 'ui') : source;
  const output = resolve(root, 'modules', module, 'dist');
  await mkdir(output, { recursive: true });
  const result = await build({
    absWorkingDir: root, entryPoints: [resolve(source, name + '.' + extension)],
    bundle: true, format: 'iife', minify: true, target: 'es2022', write: false,
    metafile: true, legalComments: 'inline',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  inputs.push(...Object.keys(result.metafile.inputs));
  const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
  new Script(js);
  let css = await readFile(resolve(presentation, (shared === 'openui_umami' ? 'ask' : name) + '.css'), 'utf8');
  if ((shared || module) === 'openui_umami') {
    for (const [file, input] of Object.entries(artwork)) {
      inputs.push(input);
      const bytes = await readFile(resolve(root, input));
      const mime = file.endsWith('.woff2') ? 'font/woff2' : 'image/webp';
      if (shared) {
        css = css.replace('url(' + file + ')', 'url(data:' + mime + ';base64,' + bytes.toString('base64') + ')');
      }
      else if (file.endsWith('.woff2')) await writeFile(resolve(output, file), bytes);
      else css = css.replace('url(' + file + ')', 'url(../ui/' + file + ')');
    }
  }
  if (module === 'openui_umami') {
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
console.log('Built Commerce and OpenUI bundles.');
