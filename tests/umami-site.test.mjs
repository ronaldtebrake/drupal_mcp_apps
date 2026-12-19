import assert from 'node:assert/strict';
import test from 'node:test';
import { mkdtemp, mkdir, copyFile, writeFile, readFile, realpath, symlink, rm, readdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';

const source = fileURLToPath(new URL('../', import.meta.url)).replace(/\/$/, '');
const openui = join(source, '..', 'drupal_openui');
const script = join(source, 'examples/umami-site/create.sh');
const run = (...args) => spawnSync('bash', [script, ...args], { encoding: 'utf8' });

test('local umami bootstrap refuses existing directories and symlinks before running Composer', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openui-bootstrap-guard-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'keep.txt'), 'Existing site data');
  const existing = run(directory);
  assert.notEqual(existing.status, 0);
  assert.match(existing.stderr, /Refusing to change an existing directory/);
  assert.equal(await readFile(join(directory, 'keep.txt'), 'utf8'), 'Existing site data');
  const link = join(directory, 'site-link');
  await symlink(join(directory, 'nonexistent-target'), link);
  for (const path of [link, link + '/']) {
    const linked = run(path);
    assert.notEqual(linked.status, 0);
    assert.match(linked.stderr, /Refusing to change an existing directory or symlink/);
  }
  assert.deepEqual((await readdir(directory)).sort(), ['keep.txt', 'site-link']);
});

test('invalid ports and missing parent directories are rejected without provisioning', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openui-bootstrap-input-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const port of ['80', '65536', '8910;echo bad', 'abc']) {
    const result = run(join(directory, 'new-site'), port);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /integer port/);
  }
  const missing = run(join(directory, 'missing-parent', 'new-site'));
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /parent directory must already exist/);
  assert.deepEqual(await readdir(directory), []);
});

test('installer rejects destinations inside either checkout through symlinked parents', async (t) => {
  if (spawnSync('php', ['--version']).status !== 0) { t.skip('PHP is needed for the installation helper.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'openui-bootstrap-sources-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'composer'), '#!/bin/sh\necho "Unexpected Composer call" >&2\nexit 1\n', { mode: 0o700 });
  for (const [name, path] of [['apps', source], ['openui', openui]]) {
    await symlink(path, join(directory, name));
    const result = spawnSync('bash', [script, join(directory, name, 'new-umami-site')], {
      encoding: 'utf8', env: { ...process.env, PATH: directory + ':' + process.env.PATH },
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /outside both checkouts/);
  }
});

test('Studio installs the editorial workflow alongside the reusable renderer', async (t) => {
  if (spawnSync('php', ['--version']).status !== 0) { t.skip('PHP is needed for the installation helper.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'openui-studio-manifest-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'private'));
  await writeFile(join(directory, 'composer.json'), JSON.stringify({ repositories: [], require: {} }));
  const prepared = spawnSync('php', [
    join(source, 'examples/umami-site/prepare.php'), 'project', source, directory, '8910', '0', '1',
  ], { encoding: 'utf8' });
  assert.equal(prepared.status, 0, prepared.stderr);
  assert.deepEqual((await readdir(join(directory, 'packages/openui/modules'))).sort(),
    ['openui_canvas', 'openui_content', 'openui_elements', 'openui_views']);
  const custom = join(directory, 'web/modules/custom');
  const examples = ['openui_drafts', 'openui_drafts_canvas', 'openui_recipe_modes', 'openui_umami'];
  assert.deepEqual((await readdir(custom)).sort(), examples);
  for (const id of examples) {
    const file = id + '.info.yml';
    assert.deepEqual(await readFile(join(custom, id, file)), await readFile(join(source, 'modules', id, file)));
    assert.equal((await readdir(join(custom, id))).includes('tests'), false);
  }
});

test('new project manifest pins the promised core release and excludes fixture/dependency trees', async (t) => {
  if (spawnSync('php', ['--version']).status !== 0) { t.skip('PHP is needed for the installation helper.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'openui-bootstrap-manifest-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'private'));
  const core = ['drupal/core-recommended', 'drupal/core-composer-scaffold', 'drupal/core-project-message', 'drupal/core-recipe-unpack'];
  await writeFile(join(directory, 'composer.json'), JSON.stringify({ repositories: [], require: Object.fromEntries(core.map((name) => [name, '^11.4'])) }));
  const prepared = spawnSync('php', [join(source, 'examples/umami-site/prepare.php'), 'project', source, directory, '8910'], { encoding: 'utf8' });
  assert.equal(prepared.status, 0, prepared.stderr);
  const manifest = JSON.parse(await readFile(join(directory, 'composer.json'), 'utf8'));
  for (const name of core) assert.equal(manifest.require[name], '11.4.15');
  assert.equal(manifest.require['drupal/ai'], undefined);
  assert.equal(manifest.require['drupal/openui'], '1.0.x-dev');
  assert.equal(manifest.repositories[0].options.versions['drupal/openui'], manifest.require['drupal/openui']);
  assert.equal(manifest.require['drupal/mcp_server'], undefined);
  assert.equal(manifest.require['mcp/sdk'], undefined);
  assert.equal(manifest.require['drupal/mcp_apps'], undefined);
  assert.equal(manifest.require['cweagans/composer-patches'], undefined);
  const snapshot = join(directory, 'packages/openui');
  assert.deepEqual(await readFile(join(snapshot, 'composer.json')), await readFile(join(openui, 'composer.json')));
  assert.deepEqual((await readdir(join(snapshot, 'modules'))).sort(), ['openui_content']);
  const umamiInfo = 'openui_umami/openui_umami.info.yml';
  assert.deepEqual(await readFile(join(directory, 'web/modules/custom', umamiInfo)), await readFile(join(source, 'modules', umamiInfo)));
  const files = await readdir(join(directory, 'packages/openui'));
  assert.equal(files.includes('node_modules'), false);
  assert.equal(files.includes('tests'), false);
  assert.equal(files.includes('examples'), false);
  const umami = await readdir(join(directory, 'web/modules/custom/openui_umami'));
  assert.equal(umami.includes('tests'), false);
  assert.ok(umami.includes('dist'));
  for (const file of ['LICENSE.txt', 'THIRD_PARTY_NOTICES.md']) {
    assert.deepEqual(await readFile(join(directory, 'web/modules/custom/openui_umami', file)), await readFile(join(source, file)));
  }
});

test('MCP installation pins reviewed root packages and includes a private restart helper without AI', async (t) => {
  if (spawnSync('php', ['--version']).status !== 0) { t.skip('PHP is needed for the installation helper.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'openui-mcp-manifest-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'private'));
  await writeFile(join(directory, 'composer.json'), JSON.stringify({ repositories: [], require: { 'drupal/core-recommended': '^11.4' } }));
  const result = spawnSync('php', [join(source, 'examples/umami-site/prepare.php'), 'project', source, directory, '8925', '1'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const snapshot = join(directory, 'packages/openui');
  const configured = spawnSync('php', [join(snapshot, 'patches/configure.php'), directory], { encoding: 'utf8' });
  assert.equal(configured.status, 0, configured.stderr);
  const manifest = JSON.parse(await readFile(join(directory, 'composer.json'), 'utf8'));
  assert.deepEqual((await readdir(join(snapshot, 'modules'))).sort(), ['openui_content', 'openui_mcp']);
  const custom = join(directory, 'web/modules/custom');
  assert.deepEqual((await readdir(custom)).sort(), ['openui_umami', 'openui_umami_mcp']);
  for (const name of ['openui_umami', 'openui_umami_mcp']) {
    for (const file of ['LICENSE.txt', 'THIRD_PARTY_NOTICES.md']) {
      assert.deepEqual(await readFile(join(custom, name, file)), await readFile(join(source, file)));
    }
  }
  assert.deepEqual(await readFile(join(snapshot, 'patches/patches.json')), await readFile(join(openui, 'patches/patches.json')));
  assert.equal(manifest.require['drupal/mcp_apps'], undefined);
  assert.equal(manifest.require['drupal/commerce'], undefined);
  assert.equal(manifest.require['drupal/ai'], undefined);
  const reviewed = JSON.parse(await readFile(join(openui, 'patches/patches.json'), 'utf8'));
  for (const [name, constraint] of Object.entries(reviewed.extra.openui.requirements)) {
    assert.equal(manifest.require[name], constraint, name);
  }
  assert.ok(manifest.require['mcp/sdk']);
  assert.ok(manifest.require['drupal/mcp_server']);
  assert.equal(manifest.require['cweagans/composer-patches'], '^2.0');
  assert.equal(manifest.config['allow-plugins']['cweagans/composer-patches'], true);
  assert.equal(manifest['minimum-stability'], 'dev');
  assert.equal(manifest['prefer-stable'], true);
  assert.deepEqual(Object.keys(manifest.extra.patches).sort(), Object.keys(reviewed.patches).sort());
  for (const [name, patches] of Object.entries(reviewed.patches)) {
    assert.equal(manifest.extra.patches[name].length, patches.length);
    for (const [index, original] of patches.entries()) {
      const patch = manifest.extra.patches[name][index];
      assert.equal(patch.url, 'patches/openui/' + original.url);
      assert.equal(patch.sha256, original.sha256);
      assert.equal(createHash('sha256').update(await readFile(join(directory, patch.url))).digest('hex'), original.sha256);
    }
  }
  const site = JSON.parse(await readFile(join(directory, 'private/site.json'), 'utf8'));
  assert.equal(site.mcp, true);
  assert.equal(site.source, await realpath(source));
  assert.match(await readFile(join(directory, 'judge.sh'), 'utf8'), /server\.mjs.*--fixture/);
  const port = spawnSync('php', [join(source, 'examples/umami-site/prepare.php'), 'host-port', directory, '8926'], { encoding: 'utf8' });
  assert.equal(port.status, 0, port.stderr);
  assert.equal(JSON.parse(await readFile(join(directory, 'private/site.json'), 'utf8')).host_port, 8926);
  assert.notEqual(spawnSync('php', [join(source, 'examples/umami-site/prepare.php'), 'host-port', directory, '8925']).status, 0);
});

test('judge installer rejects existing sites and ambiguous ports before provisioning', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openui-judge-guards-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await writeFile(join(directory, 'keep.txt'), 'Keep the existing site');
  const judge = fileURLToPath(new URL('../examples/umami-site/judge.sh', import.meta.url));
  for (const flags of [[], ['--picker']]) {
    const existing = spawnSync('bash', [judge, ...flags, directory], { encoding: 'utf8' });
    assert.notEqual(existing.status, 0);
    assert.match(existing.stderr, /Refusing to change/);
  }
  for (const ports of [['8925', '8925'], ['8925', '65536'], ['8925', '8926;echo unsafe']]) {
    const invalid = spawnSync('bash', [judge, join(directory, 'new'), ...ports], { encoding: 'utf8' });
    assert.notEqual(invalid.status, 0);
    assert.match(invalid.stderr, /port/);
  }
  assert.equal(await readFile(join(directory, 'keep.txt'), 'utf8'), 'Keep the existing site');
  assert.deepEqual(await readdir(directory), ['keep.txt']);
});

test('local HTTP server starts inside the document root with absolute paths and parallel workers', async (t) => {
  const directory = await mkdtemp(join(tmpdir(), 'openui-server cwd-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  for (const name of ['private', 'web', 'bin']) await mkdir(join(directory, name));
  await writeFile(join(directory, 'private/site.json'), '{}');
  await writeFile(join(directory, 'web/.ht.router.php'), '<?php');
  await copyFile(fileURLToPath(new URL('../examples/umami-site/serve.sh', import.meta.url)), join(directory, 'serve.sh'));
  await writeFile(join(directory, 'bin/php'), '#!/usr/bin/env bash\nif [[ "$1" == "-r" ]]; then echo 8910; else printf "%s\\n" "$PWD" "$PHP_CLI_SERVER_WORKERS" "$@" > "$OPENUI_TEST_REPORT"; fi\n', { mode: 0o700 });
  const report = join(directory, 'report.txt');
  const result = spawnSync('bash', [join(directory, 'serve.sh')], { encoding: 'utf8', env: { ...process.env, PATH: join(directory, 'bin') + ':' + process.env.PATH, OPENUI_TEST_REPORT: report } });
  assert.equal(result.status, 0, result.stderr);
  const lines = (await readFile(report, 'utf8')).trim().split('\n');
  assert.equal(lines[0], await realpath(join(directory, 'web')));
  assert.equal(lines[1], '4');
  assert.deepEqual(lines.slice(2), ['-d', 'memory_limit=512M', '-d', 'max_execution_time=180', '-S', '127.0.0.1:8910', '-t', lines[0], lines[0] + '/.ht.router.php']);
});

test('disposable sites receive distinct stable session names without losing Drupal session defaults', (t) => {
  if (spawnSync('php', ['--version']).status !== 0) { t.skip('PHP is needed for the installation helper.'); return; }
  const helper = fileURLToPath(new URL('../examples/umami-site/session-settings.php', import.meta.url));
  const check = spawnSync('php', ['-r', `
    require $argv[1];
    $defaults = ['gc_probability' => 1, 'gc_divisor' => 100, 'gc_maxlifetime' => 200000, 'cookie_lifetime' => 2000000, 'cookie_samesite' => 'Lax', 'name_suffix' => ''];
    $one = umamiSessionOptions($defaults, '/tmp/site-one');
    $two = umamiSessionOptions($defaults, '/tmp/site-two');
    $repeat = umamiSessionOptions($defaults, '/tmp/site-one', ['cookie_lifetime' => 3600]);
    echo json_encode(compact('defaults', 'one', 'two', 'repeat'), JSON_THROW_ON_ERROR);
  `, helper], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr);
  const { defaults, one, two, repeat } = JSON.parse(check.stdout);
  assert.ok(one.name_suffix.length > 0);
  assert.notEqual(one.name_suffix, two.name_suffix);
  assert.equal(one.name_suffix, repeat.name_suffix);
  assert.deepEqual({ ...one, name_suffix: '' }, defaults);
  assert.equal(repeat.cookie_lifetime, 3600);
});

test('verification invokes the Drush PHP entry rather than interpreting its Composer shell launcher', async (t) => {
  if (spawnSync('php', ['--version']).status !== 0) { t.skip('PHP is needed for the installation helper.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'openui-drush-entry-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  await mkdir(join(directory, 'private'));
  await mkdir(join(directory, 'vendor/drush/drush'), { recursive: true });
  await mkdir(join(directory, 'vendor/bin'));
  await writeFile(join(directory, 'private/site.json'), JSON.stringify({ base_url: 'http://127.0.0.1:8920' }));
  await writeFile(join(directory, 'vendor/bin/drush'), '#!/bin/sh\necho WRONG_ENTRY\n');
  await writeFile(join(directory, 'vendor/drush/drush/drush.php'), '<?php echo json_encode(["memory" => ini_get("memory_limit"), "args" => $argv], JSON_THROW_ON_ERROR);');
  await copyFile(fileURLToPath(new URL('../examples/umami-site/verify.sh', import.meta.url)), join(directory, 'verify.sh'));
  const result = spawnSync('bash', [join(directory, 'verify.sh')], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const invoked = JSON.parse(result.stdout);
  assert.equal(invoked.memory, '512M');
  assert.equal(invoked.args[0], 'vendor/drush/drush/drush.php');
  assert.equal(invoked.args.at(-2), 'php:script');
  assert.equal(invoked.args.at(-1), 'tools/umami-site/verify.php');
});

for (const picker of [false, true]) {
  test(`judge launcher opens the ${picker ? 'picker' : 'streaming host'} and stops both owned process groups`, async (t) => {
    await checkJudgeLauncher(t, picker);
  });
}

async function checkJudgeLauncher(t, picker) {
  if (process.platform === 'win32' || spawnSync('php', ['--version']).status !== 0) { t.skip('POSIX process groups and PHP are required.'); return; }
  const directory = await mkdtemp(join(tmpdir(), 'openui-judge-cleanup-'));
  const site = join(directory, 'site');
  const source = join(directory, 'source');
  const bin = join(directory, 'bin');
  const host = join(source, picker ? 'examples/umami-codex/browser' : 'examples/mcp-umami-host');
  for (const path of [join(site, 'private'), join(site, 'tools/umami-site'), host, bin]) await mkdir(path, { recursive: true });
  await writeFile(join(site, 'private/site.json'), JSON.stringify({ source, port: 8925, host_port: 8926, mcp: true }));
  await writeFile(join(site, 'private/demo-credentials.json'), '{}');
  await writeFile(join(host, 'server.mjs'), '// Not executed by the isolated fake server.');
  await writeFile(join(site, 'tools/umami-site/verify-mcp.php'), '<?php echo "fixture verification complete\\n";');
  const sleeper = 'sleep 60 &\nprintf "%s %s\\n" "$$" "$!" >> "$OPENUI_TEST_PIDS"\nwait\n';
  await writeFile(join(site, 'serve.sh'), '#!/usr/bin/env bash\n' + sleeper, { mode: 0o700 });
  await writeFile(join(bin, 'node'), '#!/usr/bin/env bash\ncase "$1" in */server.mjs)\n' + sleeper + ';; *) cat >/dev/null ;; esac\n', { mode: 0o700 });
  await copyFile(fileURLToPath(new URL('../examples/umami-site/judge-run.sh', import.meta.url)), join(site, 'judge.sh'));
  const report = join(directory, 'pids.txt');
  const child = spawn('bash', [join(site, 'judge.sh'), ...(picker ? ['--picker'] : [])], { env: { ...process.env, PATH: bin + ':' + process.env.PATH, OPENUI_TEST_PIDS: report }, stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  let errors = '';
  child.stderr.on('data', (data) => { errors += data; });
  const ended = new Promise((resolve) => child.once('exit', (code, signal) => resolve({ code, signal })));
  t.after(async () => { if (child.exitCode === null) child.kill('SIGTERM'); await ended; await rm(directory, { recursive: true, force: true }); });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Judge fixture did not start: ' + errors)), 5000);
    child.stdout.on('data', (data) => {
      output += data;
      if (output.includes('Server logs:')) { clearTimeout(timer); resolve(); }
    });
    child.once('exit', (code) => { clearTimeout(timer); reject(new Error('Judge fixture exited before ready: ' + code + ' ' + errors)); });
  });
  assert.ok(output.includes('http://127.0.0.1:8926/' + (picker ? 'picker' : '') + '\n'));
  assert.ok(output.includes('judge.sh' + (picker ? ' --picker' : '') + '\n'));
  const pids = (await readFile(report, 'utf8')).trim().split(/\s+/).map(Number);
  assert.equal(pids.length, 4, 'Both server parents and their worker children started.');
  child.kill('SIGINT');
  assert.equal((await ended).code, 130);
  for (const pid of pids) {
    let gone = false;
    for (let attempt = 0; attempt < 50 && !gone; attempt++) {
      try { process.kill(pid, 0); }
      catch (error) { if (error.code !== 'ESRCH') throw error; gone = true; }
      if (!gone) await new Promise((resolve) => setTimeout(resolve, 20));
    }
    assert.ok(gone, `Owned process ${pid} still runs after Ctrl+C.`);
  }
}
