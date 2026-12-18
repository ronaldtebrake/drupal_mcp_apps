import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { tmpdir } from 'node:os';

if (process.argv.length !== 3) throw new Error('Provide a new output directory.');
const out = resolve(process.argv[2]);
const php = 'node_modules/@php-wasm/web-8-4/asyncify';
const moduleDir = '../../../drupal_openui';
const umami = '../../modules/openui_umami';
await mkdir(out);

// Only explicitly selected browser assets go into the Pages artifact.
for (const file of [
  'index.html', 'picker.css', php + '/php_8_4.js', moduleDir + '/dist/renderer.js',
  umami + '/dist/dm.woff2', umami + '/dist/fraunces.woff2', umami + '/ui/tomatoes.webp',
]) {
  await copyFile(file, join(out, basename(file)));
}
await copyFile('../../docs/buildathon/Canvas-editor.png', join(out, 'canvas.png'));
await copyFile('../../docs/buildathon/OpenUI-for-Drupal-Showcase.mp4', join(out, 'showcase.mp4'));
for (const ext of ['mp4', 'en.vtt']) {
  await copyFile('../../docs/buildathon/OpenUI-for-Drupal-Extended.' + ext, join(out, 'walkthrough.' + ext));
}
// The trace captures preview request times. Use the actual gap between the
// first card and the full pair, without slowing down the recorded answer.
const recording = JSON.parse(await readFile('../../docs/buildathon/evidence/recording.json', 'utf8'));
const [, main, pair] = recording.operations.filter(op => op.operation === 'preview');
const cardInterval = Math.round((pair.at - main.at) * 1000);
if (!(cardInterval > 0)) throw new Error('Missing recorded card timing.');
const turns = recording.turns.map(({ input, output }) => {
  const match = /^(.+?)\n\n```openui-lang\n(.+)\n```$/s.exec(output);
  if (!match) throw new Error('Expected a recorded reply and OpenUI Lang block.');
  return { input, reply: match[1], program: match[2] };
});
await build({
  define: { RECORDED_TURNS: JSON.stringify(turns), CARD_INTERVAL_MS: String(cardInterval) },
  entryPoints: ['app.js', 'worker.js'],
  // Discard esbuild's source path comments, including symlink targets.
  minifyWhitespace: true,
  preserveSymlinks: true,
  bundle: true,
  format: 'esm',
  external: ['worker_threads', './php_8_4.js', './renderer.js'],
  outdir: out,
});
// Always provision a fresh site. There is deliberately no site path option.
const staging = await mkdtemp(join(tmpdir(), 'openui-umami-'));
try {
  const site = join(staging, 'site');
  const archive = join(site, 'private', 'sandbox.zip');
  execFileSync('bash', ['../umami-site/create.sh', site, '--studio'], { stdio: 'inherit' });
  const drush = [
    '-d', 'memory_limit=512M', 'vendor/drush/drush/drush.php', '--root=' + site + '/web',
    '--uri=http://127.0.0.1:8920',
  ];
  // Report discovery before images.php restricts the two browser libraries.
  execFileSync('php', [...drush, 'openui:doctor', '--fail-on-warning'], { cwd: site, stdio: 'inherit' });
  execFileSync('php', [...drush, 'php:script', resolve('catalog-check.php')], { cwd: site, stdio: 'inherit' });
  execFileSync('php', [...drush, 'php:script', resolve('images.php')], { cwd: site, stdio: 'inherit' });
  execFileSync('php', ['pack.php', site, archive], { stdio: 'inherit' });
  const variant = (await readdir(php)).find(name => /^8_4_\d+$/.test(name));
  for (const [file, name] of [[archive, 'umami'], [join(php, variant, 'php_8_4.wasm'), 'php']]) {
    const compressed = gzipSync(await readFile(file), { level: 9 });
    await writeFile(join(out, name + '.bin'), compressed);
    console.log(name, compressed.length, 'compressed bytes');
  }
} finally {
  await rm(staging, { recursive: true, force: true });
}

// Keep an older cached page from mixing with a different PHP/JS release.
// Hash dependencies before their importers so any update reaches index.html.
for (const [file, dependencies] of [
  ['worker.js', ['php.bin', 'umami.bin', 'php_8_4.js']],
  ['app.js', ['worker.js', 'renderer.js']],
  ['index.html', ['picker.css', 'app.js', 'showcase.mp4', 'canvas.png', 'walkthrough.mp4', 'walkthrough.en.vtt']],
]) {
  const path = join(out, file);
  let source = await readFile(path, 'utf8');
  for (const asset of dependencies) {
    const version = createHash('sha256').update(await readFile(join(out, asset))).digest('hex').slice(0, 12);
    if (!source.includes('./' + asset)) throw new Error('Missing asset reference ' + asset);
    source = source.replaceAll('./' + asset, './' + asset + '?v=' + version);
  }
  await writeFile(path, source);
}

const notices = await Promise.all([
  'credits.txt', '../../LICENSE.txt', 'node_modules/ini/LICENSE', '../../THIRD_PARTY_NOTICES.md',
  moduleDir + '/THIRD_PARTY_NOTICES.md',
].map(path => readFile(path, 'utf8')));
await writeFile(join(out, 'credits.txt'), notices.join('\n\n'));

// Inspect the final bytes, including both compressed payloads, before Pages
// can upload the artifact. Keep the auditor outside the published directory.
execFileSync('php', ['audit.php', out], { stdio: 'inherit' });
