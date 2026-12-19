<?php

declare(strict_types=1);

require __DIR__ . '/audit.php';

function mustReject(callable $inspect): void {
  try {
    $inspect();
  }
  catch (AuditFailure) {
    return;
  }
  throw new RuntimeException('Privacy audit missed a test case.');
}

// These examples are synthetic. Do not copy tokens or build credentials here.
inspectBytes('Author <test@example.invalid>');
inspectMemberName('web/core/lib/Drupal/Core/Site/Settings.php');
foreach (['openui_recipe_modes', 'openui_drafts', 'openui_drafts_canvas'] as $module) {
  inspectMemberName("web/modules/custom/$module/$module.info.yml");
}
mustReject(fn() => inspectMemberName('web/modules/custom/openui_drafts_private/site.php'));
foreach (['/Users/example/build', 'ghp_' . str_repeat('Q', 36), json_encode(['password' => str_repeat('0', 48)])] as $canary) {
  mustReject(fn() => inspectBytes($canary));
}
foreach (['vendor/pkg/.env', 'web/core/../secret', 'web/sites/default/files/file.jpg', 'vendor/pkg/demo-credentials.json'] as $name) {
  mustReject(fn() => inspectMemberName($name));
}

// A clean fixture must pass before introducing one leak at a time.
$file = tmpfile();
$path = stream_get_meta_data($file)['uri'];
$db = new PDO('sqlite:' . $path);
$db->exec("CREATE TABLE users_field_data (pass, mail, init, login, access, uid, name);
  INSERT INTO users_field_data VALUES ('', '', '', 0, 0, 2, 'sample_author_2');
  CREATE TABLE key_value (collection, name);
  CREATE TABLE config (name, data);
  CREATE TABLE cache_data (data);
  CREATE TABLE locale_file (data)");
$db = NULL;
$clean = file_get_contents($path);
inspectDatabase($clean);
foreach ([
  'UPDATE users_field_data SET login = 1',
  "UPDATE users_field_data SET name = 'unexpected_account'",
  "INSERT INTO key_value VALUES ('state', 'system.private_key')",
  "INSERT INTO config VALUES ('other', 'test@example.invalid')",
  "INSERT INTO cache_data VALUES ('fixture')",
  "INSERT INTO locale_file VALUES ('fixture')",
] as $change) {
  file_put_contents($path, $clean);
  $db = new PDO('sqlite:' . $path);
  $db->exec($change);
  $db = NULL;
  mustReject(fn() => inspectDatabase(file_get_contents($path)));
}
echo "Public sandbox audit tests passed.\n";
