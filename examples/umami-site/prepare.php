<?php

declare(strict_types=1);

require_once __DIR__ . '/session-settings.php';

/** Local bootstrap file operations. Never bootstraps or modifies another site. */
function saveJson(string $path, array $value): void {
  if (file_put_contents($path, json_encode($value, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR) . "\n") === FALSE) {
    throw new RuntimeException('Could not write a local setup file.');
  }
  chmod($path, 0600);
}

/** Copy only package source/assets; never follow links or include dependencies. */
function copyPackage(string $from, string $to): void {
  if (is_link($from)) {
    throw new RuntimeException('The module snapshot may not contain symbolic links: ' . $from);
  }
  if (is_dir($from)) {
    if (!is_dir($to) && !mkdir($to, 0700, TRUE)) {
      throw new RuntimeException('Could not create the module snapshot.');
    }
    foreach (new DirectoryIterator($from) as $entry) {
      if ($entry->isDot() || in_array($entry->getFilename(), ['node_modules', 'vendor', 'tests', '.git', '.DS_Store'], TRUE)) {
        continue;
      }
      copyPackage($entry->getPathname(), $to . '/' . $entry->getFilename());
    }
  }
  elseif (!is_file($from) || !copy($from, $to)) {
    throw new RuntimeException('Could not copy a required module file: ' . $from);
  }
}

/** Add session isolation without rewriting other private settings or services. */
function configureSessionIsolation(string $target): void {
  $target = realpath($target) ?: throw new RuntimeException('The local site directory does not exist.');
  require_once $target . '/vendor/autoload.php';
  $settingsPath = $target . '/private/settings.php';
  if (!is_file($settingsPath) || !is_file($target . '/private/site.json')) {
    throw new RuntimeException('Only a generated umami site can receive this local setting.');
  }
  $defaults = Symfony\Component\Yaml\Yaml::parseFile($target . '/web/sites/default/default.services.yml');
  $path = $target . '/private/services.yml';
  $services = is_file($path) ? Symfony\Component\Yaml\Yaml::parseFile($path) : [];
  if (!is_array($services)) {
    throw new RuntimeException('The private services file must contain a YAML mapping.');
  }
  $services['parameters']['session.storage.options'] = umamiSessionOptions(
    $defaults['parameters']['session.storage.options'] ?? [],
    $target,
    $services['parameters']['session.storage.options'] ?? [],
  );
  file_put_contents($path, Symfony\Component\Yaml\Yaml::dump($services, 8, 2));
  chmod($path, 0600);
  $line = '$settings[\'container_yamls\'][] = ' . var_export($path, TRUE) . ';';
  if (!str_contains(file_get_contents($settingsPath), $line)) {
    file_put_contents($settingsPath, "\n" . $line . "\n", FILE_APPEND);
  }
}

$operation = $argv[1] ?? '';
if ($operation === 'preflight' || $operation === 'project') {
  $source = realpath($argv[2]) ?: throw new RuntimeException('Missing drupal_mcp_apps checkout.');
  $openui = realpath(dirname($source) . '/drupal_openui');
  if (!$openui || !is_file($openui . '/openui.info.yml')) {
    throw new RuntimeException('Check out drupal_openui beside drupal_mcp_apps before installing Umami.');
  }
  if (is_link($source . '/modules') || is_link($openui . '/modules')) {
    throw new RuntimeException('The module snapshot may not contain symbolic links.');
  }
  // create.sh resolves the parent before the site exists. Recheck the actual
  // destination after Composer creates it, before copying either checkout.
  $target = $operation === 'preflight' ? $argv[3] : realpath($argv[3]);
  if (!$target || str_starts_with($target . '/', $source . '/') || str_starts_with($target . '/', $openui . '/')) {
    throw new RuntimeException('Choose a disposable directory outside both checkouts.');
  }
}
if ($operation === 'preflight') {
  if (PHP_VERSION_ID < 80300) {
    throw new RuntimeException('PHP 8.3 or later is required.');
  }
  foreach (['curl', 'dom', 'gd', 'mbstring', 'openssl', 'pdo_sqlite', 'sqlite3', 'xml'] as $extension) {
    if (!extension_loaded($extension)) {
      throw new RuntimeException('Enable the PHP extension: ' . $extension);
    }
  }
  if (version_compare(SQLite3::version()['versionString'], '3.45', '<')) {
    throw new RuntimeException('Drupal 11 requires SQLite 3.45 or later.');
  }
  exit;
}

if ($operation === 'project') {
  $port = $argv[4];
  $mcp = ($argv[5] ?? '0') === '1';
  $snapshot = $target . '/packages/openui';
  if (is_link($target . '/packages') || !mkdir($snapshot, 0700, TRUE)) {
    throw new RuntimeException('Expected a new local package directory.');
  }
  // Only OpenUI is a Composer dependency. Include the two Umami modules
  // directly so the host project's Commerce dependencies stay out of Drupal.
  foreach (['config', 'dist', 'patches', 'src', 'ui', 'composer.json', 'LICENSE.txt', 'THIRD_PARTY_NOTICES.md', 'README.md', 'modules/openui_content'] as $path) {
    copyPackage($openui . '/' . $path, $snapshot . '/' . $path);
  }
  foreach (glob($openui . '/openui.*') as $path) {
    copyPackage($path, $snapshot . '/' . basename($path));
  }
  // Keep the example modules outside the reusable Composer package.
  $custom = $target . '/web/modules/custom';
  foreach (['/web', '/web/modules', '/web/modules/custom'] as $path) {
    if (is_link($target . $path)) {
      throw new RuntimeException('The local module directory must not be a symlink.');
    }
  }
  copyPackage($source . '/modules/openui_umami', $custom . '/openui_umami');
  copyPackage($source . '/THIRD_PARTY_NOTICES.md', $custom . '/openui_umami/THIRD_PARTY_NOTICES.md');
  if ($mcp) {
    copyPackage($openui . '/modules/openui_mcp', $snapshot . '/modules/openui_mcp');
    copyPackage($source . '/modules/openui_umami_mcp', $custom . '/openui_umami_mcp');
    copyPackage($source . '/THIRD_PARTY_NOTICES.md', $custom . '/openui_umami_mcp/THIRD_PARTY_NOTICES.md');
  }
  $manifest = json_decode(file_get_contents($target . '/composer.json'), TRUE, 512, JSON_THROW_ON_ERROR);
  array_unshift($manifest['repositories'], ['type' => 'path', 'url' => 'packages/openui', 'options' => ['symlink' => TRUE, 'versions' => ['drupal/openui' => '1.0.x-dev']]]);
  foreach (array_keys($manifest['require']) as $package) {
    if ($package === 'drupal/core' || str_starts_with($package, 'drupal/core-')) {
      $manifest['require'][$package] = '11.4.14';
    }
  }
  $manifest['require']['drupal/openui'] = '1.0.x-dev';
  unset($manifest['require']['drupal/ai']);
  $manifest['require']['drush/drush'] = '^13.7';
  if ($mcp) {
    $manifest['minimum-stability'] = 'dev';
    $manifest['prefer-stable'] = TRUE;
    $manifest['config']['allow-plugins']['cweagans/composer-patches'] = TRUE;
    $manifest['require']['cweagans/composer-patches'] = '^2.0';
    // Composer resolves local patch URLs against the project root, even when
    // their manifest lives inside a dependency. Commit pins also need to be
    // root requirements. The reviewed patch manifest supplies both together.
    $patches = json_decode(file_get_contents($snapshot . '/patches/patches.json'), TRUE, 512, JSON_THROW_ON_ERROR);
    foreach ($patches['extra']['openui']['requirements'] as $package => $constraint) {
      $manifest['require'][$package] = $constraint;
    }
    foreach ($patches['patches'] as $package => $items) {
      foreach ($items as $patch) {
        $filename = $patch['url'];
        if (basename($filename) !== $filename || !str_ends_with($filename, '.patch') || !is_file($snapshot . '/patches/' . $filename) || !hash_equals($patch['sha256'], hash_file('sha256', $snapshot . '/patches/' . $filename))) {
          throw new RuntimeException('An MCP patch does not match its checked-in checksum.');
        }
        $patch['url'] = 'packages/openui/patches/' . $filename;
        $manifest['extra']['patches'][$package][] = $patch;
      }
    }
  }
  saveJson($target . '/composer.json', $manifest);
  saveJson($target . '/private/site.json', ['base_url' => 'http://127.0.0.1:' . (int) $port, 'port' => (int) $port, 'source' => $source, 'mcp' => $mcp]);
  mkdir($target . '/tools/umami-site', 0700, TRUE);
  foreach (['setup.php', 'verify.php', 'verify-mcp.php'] as $name) {
    copy($source . '/examples/umami-site/' . $name, $target . '/tools/umami-site/' . $name);
  }
  foreach (['serve.sh', 'login.sh', 'verify.sh'] as $name) {
    copy($source . '/examples/umami-site/' . $name, $target . '/' . $name);
    chmod($target . '/' . $name, 0700);
  }
  if ($mcp) {
    copy($source . '/examples/umami-site/judge-run.sh', $target . '/judge.sh');
    chmod($target . '/judge.sh', 0700);
  }
  // The target is disposable; keep its private credentials out of accidental Git adds.
  file_put_contents($target . '/.gitignore', "\n/private/\n", FILE_APPEND);
  exit;
}

$target = $argv[2] ?? '';
$site = json_decode(file_get_contents($target . '/private/site.json'), TRUE, 512, JSON_THROW_ON_ERROR);
if ($operation === 'host-port') {
  $port = filter_var($argv[3] ?? NULL, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1024, 'max_range' => 65535]]);
  if (empty($site['mcp']) || !$port || $port === $site['port']) {
    throw new RuntimeException('Use a distinct host port for the generated MCP site.');
  }
  $site['host_port'] = $port;
  saveJson($target . '/private/site.json', $site);
  exit;
}
if ($operation === 'credentials') {
  require $target . '/vendor/autoload.php';
  $admin = ['base_url' => $site['base_url'], 'username' => 'umami_admin', 'password' => bin2hex(random_bytes(24))];
  $demo = ['base_url' => $site['base_url'], 'username' => 'umami_demo', 'password' => bin2hex(random_bytes(24))];
  saveJson($target . '/private/admin-credentials.json', $admin);
  saveJson($target . '/private/demo-credentials.json', $demo);
  // Keep the database outside the document root. SQLite URI path is absolute.
  $config = ['command' => ['site' => ['install' => ['options' => [
    'db-url' => 'sqlite://localhost/' . $target . '/private/site.sqlite?module=sqlite',
    'account-name' => $admin['username'], 'account-pass' => $admin['password'],
    'account-mail' => 'admin@example.invalid', 'site-mail' => 'demo@example.invalid',
    'site-name' => 'OpenUI for Drupal · Umami demo',
  ]]]]];
  mkdir($target . '/private/install', 0700);
  file_put_contents($target . '/private/install/drush.yml', Symfony\Component\Yaml\Yaml::dump($config, 8, 2));
  exit;
}

if ($operation === 'settings') {
  mkdir($target . '/private/files', 0700);
  mkdir($target . '/private/tmp', 0700);
  $settings = ['trusted_host_patterns' => ['^127\\.0\\.0\\.1$', '^localhost$'], 'file_private_path' => $target . '/private/files', 'file_temp_path' => $target . '/private/tmp'];
  $lines = ["<?php\n// Generated local-only settings. No model keys are stored here.\n"];
  foreach ($settings as $key => $value) {
    $lines[] = '$settings[' . var_export($key, TRUE) . '] = ' . var_export($value, TRUE) . ";\n";
  }
  file_put_contents($target . '/private/settings.php', implode('', $lines));
  chmod($target . '/web/sites/default', 0700);
  chmod($target . '/web/sites/default/settings.php', 0600);
  file_put_contents($target . '/web/sites/default/settings.php', "\nrequire " . var_export($target . '/private/settings.php', TRUE) . ";\n", FILE_APPEND);
  configureSessionIsolation($target);
  exit;
}
if ($operation === 'session-isolation') {
  configureSessionIsolation($target);
  echo "Configured a unique local session name. Rebuild Drupal's cache before signing in again.\n";
  exit;
}
throw new RuntimeException('Unknown local setup operation.');
