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
  $pdo->exec("UPDATE users_field_data SET pass = '', mail = '', init = '', login = 0, access = 0");
  foreach ($pdo->query("SELECT name FROM sqlite_master WHERE type = 'table'")->fetchAll(PDO::FETCH_COLUMN) as $table) {
    if (str_starts_with($table, 'cache') || in_array($table, ['key_value_expire', 'watchdog', 'sessions', 'semaphore', 'batch', 'queue', 'flood', 'locales_location', 'locales_target', 'locales_source'], TRUE)) {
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
  foreach (['vendor', 'web/core', 'web/modules/custom/openui_umami', 'web/modules/contrib/openui', 'web/modules/contrib/canvas', 'web/sites/default/files'] as $path) {
    $directory = "$root/$path";
    $files = new RecursiveIteratorIterator(new RecursiveDirectoryIterator($directory, FilesystemIterator::SKIP_DOTS));
    foreach ($files as $file) {
      $key = substr($file->getPathname(), strlen($root) + 1);
      if (!$file->isFile() || $file->isLink() || preg_match('~/(?:test|[Tt]ests|node_modules|default_content|fixtures|translations|[.][^/]+)(/|$)~', $key)) {
        continue;
      }
      if ($path === 'web/sites/default/files' && !preg_match('~^web/sites/default/files/(?:styles/\w+/public/)?(?:watercress-soup|veggie-pasta-bake|pizza|thai-green-curry|mediterranean-quiche|mushrooms)-umami[.]jpg(?:[.]avif)?$~iD', $key)) {
        continue;
      }
      // Omit the editor, CLI tooling, screenshots, unused themes and test
      // data. Preserve core extension discovery, source and license files.
      if (preg_match('~^web/core/(?:assets/vendor/ckeditor5|modules/ckeditor5/js/build|themes/(?:olivero|starterkit_theme|default_admin))/' .
        '|^web/modules/contrib/canvas/(?:ui|packages|docs|scripts|phpstan_rules|coding_standards|modules|themes)/' .
        '|^vendor/(?:bin|drush|consolidation|chi-teck|nikic|php-tuf)/' .
        '|^web/modules/(?:contrib/openui/dist/renderer[.]js|custom/openui_umami/(?:dist/ask[.]js|ui/tomatoes[.]webp))$' .
        '|/(?:screenshot[.]png|yarn[.]lock|composer[.]lock|package-lock[.]json|auth[.]json)$' .
        '|[.](?:map|po|pot|gz|phar)$~', $key)) {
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
}
finally {
  unlink($database);
}
