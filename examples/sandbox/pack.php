<?php

declare(strict_types=1);

// Export a new demo Umami installation only. No local settings, logs, private
// directories, sessions, build-time passwords or auth configuration can ship.
$root = realpath($argv[1]);
if (!$root || !is_file("$root/private/site.json") || !is_file("$root/private/site.sqlite")) {
  throw new RuntimeException('An isolated Umami installation is required.');
}
$database = tempnam(sys_get_temp_dir(), 'openui-db-');
try {
  copy("$root/private/site.sqlite", $database);
  $pdo = new PDO("sqlite:$database");
  $pdo->sqliteCreateCollation('NOCASE_UTF8', 'strcasecmp');
  // Keep the disposable site's actual secrets in memory for an exact check
  // after packing. Read the installer-written salt without executing settings.
  $secrets = [];
  foreach (['admin', 'demo'] as $account) {
    $credentials = @file_get_contents("$root/private/$account-credentials.json");
    $secrets[] = json_decode($credentials ?: '', TRUE)['password'] ?? NULL;
  }
  $local = @file_get_contents("$root/web/sites/default/settings.php");
  preg_match('~^\h*\$settings\[\'hash_salt\'\]\h*=\h*\'([^\']+)\';~m', $local ?: '', $salt);
  $secrets[] = $salt[1] ?? NULL;
  foreach ($pdo->query("SELECT value FROM key_value WHERE name IN ('system.private_key', 'system.cron_key')") as $row) {
    $secrets[] = @unserialize($row['value'], ['allowed_classes' => FALSE]);
  }
  // Keep the two account names used by the worker. The anonymous account
  // has an empty name. Other recipe authors only need stable numeric IDs.
  $pdo->exec("UPDATE users_field_data SET pass = '', mail = '', init = '', login = 0, access = 0,
    name = CASE WHEN uid = 0 THEN ''
      WHEN name IN ('umami_demo', 'limited_reader') THEN name
      ELSE 'sample_author_' || uid END");
  // Drupal stores site and update recipients separately from the accounts.
  // Re-serialize the configuration so lengths stay correct. Never rewrite the
  // source site, and VACUUM below to discard old pages before packaging.
  $select = $pdo->prepare("SELECT data FROM config WHERE collection = '' AND name = ?");
  $update = $pdo->prepare("UPDATE config SET data = ? WHERE collection = '' AND name = ?");
  foreach (['system.site', 'update.settings'] as $name) {
    $select->execute([$name]);
    $value = $select->fetchColumn();
    $select->closeCursor();
    if ($value === FALSE) {
      continue;
    }
    $config = unserialize($value, ['allowed_classes' => FALSE]);
    if ($name === 'system.site') {
      $config['mail'] = '';
      $config['mail_notification'] = '';
    }
    else {
      $config['notification']['emails'] = [];
    }
    $update->bindValue(1, serialize($config), PDO::PARAM_LOB);
    $update->bindValue(2, $name);
    $update->execute();
  }
  unset($select, $update);
  foreach ($pdo->query("SELECT name FROM sqlite_master WHERE type = 'table'")->fetchAll(PDO::FETCH_COLUMN) as $table) {
    if (str_starts_with($table, 'cache') || in_array($table, ['locale_file', 'users_data', 'history', 'key_value_expire', 'watchdog', 'sessions', 'semaphore', 'batch', 'queue', 'flood', 'locales_location', 'locales_target', 'locales_source'], TRUE)) {
      $pdo->exec('DELETE FROM "' . str_replace('"', '""', $table) . '"');
    }
  }
  $pdo->exec("DELETE FROM key_value WHERE name IN ('system.private_key', 'system.cron_key') OR collection LIKE 'locale.%'");
  $pdo->exec('VACUUM');
  if ($pdo->query("SELECT COUNT(*) FROM users_field_data WHERE pass <> '' OR mail <> '' OR init <> ''")->fetchColumn()) {
    throw new RuntimeException('Unexpected user data in the demo database.');
  }
  $pdo = NULL;

  $zip = new ZipArchive();
  if ($zip->open($argv[2], ZipArchive::CREATE | ZipArchive::OVERWRITE) !== TRUE) {
    throw new RuntimeException('Cannot write the sandbox archive.');
  }
  $zip->addFile($database, 'umami.sqlite');
  $zip->addFile("$root/web/core/profiles/demo_umami/modules/demo_umami_content/default_content/LICENCE.txt", 'UMAMI-CREDITS.txt');
  $zip->addFile("$root/LICENSE.txt", 'LICENSE.txt');
  $zip->addFile(__DIR__ . '/settings.php', 'web/sites/default/settings.php');
  $zip->addFile(__DIR__ . '/sandbox.php', 'web/sandbox.php');
  $zip->addFile("$root/web/autoload.php", 'web/autoload.php');
  $zip->addFile("$root/web/sites/default/default.services.yml", 'web/sites/default/default.services.yml');
  foreach ([
    'vendor',
    'web/core',
    'web/modules/custom/openui_umami',
    'web/modules/custom/openui_drafts',
    'web/modules/custom/openui_drafts_canvas',
    'web/modules/custom/openui_recipe_modes',
    'web/modules/contrib/openui',
    'web/modules/contrib/canvas',
    'web/sites/default/files',
  ] as $path) {
    $directory = "$root/$path";
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS));
    foreach ($files as $file) {
      $key = substr($file->getPathname(), strlen($root) + 1);
      if (!$file->isFile() || $file->isLink() || preg_match('~/(?:test|[Tt]ests|node_modules|default_content|fixtures|translations|[.][^/]+)(/|$)~', $key)) {
        continue;
      }
      if ($path === 'web/sites/default/files' && !preg_match('~^web/sites/default/files/(?:styles/\w+/public/)?(?:(?:watercress-soup|veggie-pasta-bake|pizza|thai-green-curry|mediterranean-quiche|mushrooms|victoria-sponge|crema-catalana|chili-sauce|borscht-with-pork-ribs)-umami|vegan-chocolate-nut-brownies)[.]jpg(?:[.]avif)?$~iD', $key)) {
        continue;
      }
      // Omit the editor, CLI tooling, screenshots, unused themes and test
      // data. Preserve core extension discovery, source and license files.
      if (preg_match('~^web/core/(?:assets/scaffold/files|assets/vendor/ckeditor5|modules/ckeditor5/js/build|themes/(?:olivero|starterkit_theme|default_admin))/' .
        '|^web/modules/contrib/canvas/(?:ui|packages|docs|scripts|phpstan_rules|coding_standards|modules|themes)/' .
        '|^vendor/(?:bin|drush|consolidation|chi-teck|nikic|php-tuf)/' .
        '|^web/modules/(?:contrib/openui/dist/renderer[.]js|custom/openui_umami/(?:dist/ask[.]js|ui/tomatoes[.]webp))$' .
        '|/(?:phpcs[.]xml[.]dist|screenshot[.]png|yarn[.]lock|composer[.]lock|package-lock[.]json|auth[.]json)$' .
        '|[.](?:map|po|pot|gz|phar|pem|crt|key|log|bak|sqlite|sql|env)$~', $key)) {
        continue;
      }
      $zip->addFile($file->getPathname(), $key);
    }
  }
  // Compress the archive once as a whole so PHP files share a dictionary.
  for ($i = 0; $i < $zip->numFiles; $i++) {
    $zip->setCompressionIndex($i, ZipArchive::CM_STORE);
  }
  if (!$zip->close()) {
    throw new RuntimeException('Cannot finish the sandbox archive.');
  }
  // CM_STORE leaves each member's bytes contiguous, including SQLite pages.
  $archive = @file_get_contents($argv[2]);
  $verified = TRUE;
  foreach ($secrets as $secret) {
    if (!$archive || !is_string($secret) || $secret === '' || str_contains($archive, $secret)) {
      $verified = FALSE;
      break;
    }
  }
}
finally {
  unlink($database);
}
if (!$verified) {
  fwrite(STDERR, "Cannot verify removal of private sandbox credentials.\n");
  exit(1);
}
