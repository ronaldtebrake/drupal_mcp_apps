<?php

declare(strict_types=1);

// Inspect what will actually be published, independently of the packing step.
// Never put artifact contents, paths or untrusted exception messages in CI logs.
final class AuditFailure extends RuntimeException {}

function checkPublic(bool $ok, string $reason): void {
  if (!$ok) {
    throw new AuditFailure($reason);
  }
}

function inspectBytes(string $bytes): void {
  // Source and license files can contain author addresses and example code.
  // Match credential formats or literal values, not just field names.
  $patterns = [
    '~/(?:Users|private/(?:tmp|var/folders)|var/folders|home/[\w.-]+)/|/tmp/openui-|/user/reset/[0-9]+/~',
    // prepare.php generates two independent 24-byte hex account passwords.
    '~\b[a-f0-9]{48}\b~',
    '~\b(?:sk-[\w-]{20,}|gh[pours]_[a-zA-Z0-9]{20,}|github_pat_\w{20,}|AKIA[A-Z0-9]{16}|AIza[\w-]{30,}|xox[baprs]-[\w-]{15,})~',
    '~-----BEGIN [A-Z ]*PRIVATE KEY-----\s*[A-Za-z0-9+/]{24}|\bBearer [A-Za-z0-9._-]{24}~i',
    '~\b(?:https?|ssh|s?ftp)://[\w.+-]+:[^\s/@:]+@~i',
    '~\b(?:(?:api|access|auth|refresh)[_-]?(?:token|key)|client[_-]?secret|password|passwd|secret)' .
      '[\'"]?\]?\s*(?:=>?|:)\s*(?:[\'"][\w./=!@#%+-]{8,}[\'"]|[\w./=!@#%+-]{16,})~i',
  ];
  foreach ($patterns as $pattern) {
    checkPublic(preg_match($pattern, $bytes) === 0, 'Possible credential or local path');
  }
}

function inspectDatabase(string $bytes): void {
  // Scan raw bytes as well as live records to catch stale SQLite pages.
  $sensitive = '~[a-z0-9._%+-]@[a-z0-9][a-z0-9.-]{0,180}\.[a-z]{2,24}|\$(?:[SPH]\$|2[aby]\$\d\d\$)[a-z0-9./]{20}~i';
  checkPublic(preg_match($sensitive, $bytes) === 0, 'Email or password hash in database');
  $file = tmpfile();
  checkPublic(fwrite($file, $bytes) === strlen($bytes) && fflush($file), 'Cannot inspect database');
  $db = new PDO('sqlite:' . stream_get_meta_data($file)['uri']);
  $db->sqliteCreateCollation('NOCASE_UTF8', 'strcasecmp');
  $db->exec('PRAGMA query_only = ON; PRAGMA trusted_schema = OFF');
  checkPublic($db->query('PRAGMA freelist_count')->fetchColumn() === 0, 'Unused database pages');
  $accounts = $db->query("SELECT COUNT(*) FROM users_field_data
    WHERE pass IS NOT '' OR mail IS NOT '' OR init IS NOT '' OR login IS NOT 0 OR access IS NOT 0
    OR name IS NULL OR (uid = 0 AND name <> '')
    OR (uid <> 0 AND name NOT IN ('umami_demo', 'limited_reader', 'sample_author_' || uid))");
  checkPublic($accounts->fetchColumn() === 0, 'Account data');
  $state = $db->query("SELECT COUNT(*) FROM key_value
    WHERE name IN ('system.private_key', 'system.cron_key') OR collection LIKE 'locale.%'");
  checkPublic($state->fetchColumn() === 0, 'Site secrets or locale state');
  foreach ($db->query("SELECT data FROM config WHERE name IN ('system.site', 'update.settings')") as $row) {
    $data = unserialize($row['data'], ['allowed_classes' => FALSE]);
    checkPublic(is_array($data) && empty($data['mail']) && empty($data['mail_notification'])
      && empty($data['notification']['emails']), 'Site or update recipients');
  }
  $empty = [
    'users_data', 'history', 'key_value_expire', 'watchdog', 'sessions', 'semaphore', 'batch',
    'queue', 'flood', 'locales_location', 'locales_target', 'locales_source', 'locale_file',
  ];
  foreach ($db->query("SELECT name FROM sqlite_master WHERE type = 'table'")->fetchAll(PDO::FETCH_COLUMN) as $table) {
    if (str_starts_with($table, 'cache') || in_array($table, $empty, TRUE)) {
      checkPublic($db->query('SELECT COUNT(*) FROM "' . str_replace('"', '""', $table) . '"')->fetchColumn() === 0, 'Runtime data');
    }
  }
}

function inspectMemberName(string $name): void {
  if (in_array($name, [
    'umami.sqlite', 'UMAMI-CREDITS.txt', 'LICENSE.txt', 'web/sites/default/settings.php',
    'web/sandbox.php', 'web/autoload.php', 'web/sites/default/default.services.yml',
  ], TRUE)) {
    return;
  }
  $images = '~^web/sites/default/files/(?:styles/\w+/public/)?' .
    '(?:(?:watercress-soup|veggie-pasta-bake|pizza|thai-green-curry|mediterranean-quiche|mushrooms|victoria-sponge|crema-catalana|chili-sauce|borscht-with-pork-ribs)-umami|vegan-chocolate-nut-brownies)[.]jpg(?:[.]avif)?$~iD';
  if (preg_match($images, $name) === 1) {
    return;
  }
  // Every path component must be nonempty and cannot begin with a dot.
  $source = '~^(?:vendor|web/core|web/modules/(?:custom/openui_(?:umami|drafts|drafts_canvas|recipe_modes)|contrib/(?:canvas|openui)))(?:/[\w+@-][\w.+@-]*)+$~D';
  checkPublic(preg_match($source, $name) === 1, 'Unexpected archive path');
  $sensitive = '~/(?:private|node_modules|assets/scaffold/files)/' .
    '|/(?:auth|site|[^/]*(?:credentials|secret)[^/]*)\.(?:json|txt|ya?ml)$' .
    '|/(?:id_rsa|id_ed25519|passwd|phpcs\.xml\.dist)$' .
    '|\.(?:map|gz|zip|tgz|phar|p12|pem|crt|key|ini|log|bak|sqlite3?|db|sql|env)$~i';
  checkPublic(preg_match($sensitive, $name) === 0 && preg_match('~/settings(?:\.[^/]+)?\.php$~', $name) === 0, 'Sensitive archive file');
}

function inspectArchive(string $path): void {
  $zip = new ZipArchive();
  checkPublic($zip->open($path, ZipArchive::RDONLY | ZipArchive::CHECKCONS) === TRUE && $zip->getArchiveComment() === '', 'Invalid archive');
  $seen = [];
  for ($i = 0; $i < $zip->numFiles; $i++) {
    $entry = $zip->statIndex($i);
    $name = $entry['name'];
    inspectMemberName($name);
    checkPublic(!isset($seen[$name]) && $zip->getCommentIndex($i) === '', 'Unexpected archive entry');
    // The upper 16 bits hold the Unix mode. Accept only regular files.
    checkPublic($zip->getExternalAttributesIndex($i, $os, $attr) && $os === ZipArchive::OPSYS_UNIX
      && (($attr >> 16) & 0170000) === 0100000, 'Unexpected archive file type');
    $seen[$name] = TRUE;
    checkPublic($entry['comp_method'] === ZipArchive::CM_STORE && $entry['size'] <= 32 * 1024 * 1024, 'Unexpected archive encoding or size');
    $bytes = $zip->getFromIndex($i);
    checkPublic(is_string($bytes) && strlen($bytes) === $entry['size'], 'Unreadable archive entry');
    inspectBytes($bytes);
    if ($name === 'umami.sqlite') {
      inspectDatabase($bytes);
    }
    elseif ($name === 'web/sites/default/settings.php' || $name === 'web/sandbox.php') {
      checkPublic($bytes === file_get_contents(__DIR__ . '/' . basename($name)), 'Unexpected sandbox template');
    }
  }
  checkPublic(isset($seen['umami.sqlite'], $seen['web/sites/default/settings.php'], $seen['web/sandbox.php']), 'Incomplete archive');
}

// Stream both gzip payloads so the audit fits the PHP CLI memory limit.
function unpackPublic(string $path) {
  $input = fopen($path, 'rb');
  // Node's gzipSync emits no optional filename, extra fields or comment.
  checkPublic(fread($input, 4) === "\x1f\x8b\x08\x00", 'Unexpected gzip header');
  rewind($input);
  $output = tmpfile();
  $inflater = inflate_init(ZLIB_ENCODING_GZIP);
  while (!feof($input) && inflate_get_status($inflater) !== ZLIB_STREAM_END) {
    $bytes = inflate_add($inflater, fread($input, 16384));
    checkPublic(is_string($bytes) && fwrite($output, $bytes) === strlen($bytes), 'Invalid gzip payload');
  }
  checkPublic(inflate_get_status($inflater) === ZLIB_STREAM_END && inflate_get_read_len($inflater) === filesize($path), 'Incomplete or trailing gzip data');
  rewind($output);
  return $output;
}

function auditRelease(string $directory): void {
  $allowed = [
    'app.js', 'canvas.png', 'credits.txt', 'dm.woff2', 'fraunces.woff2', 'index.html',
    'php.bin', 'php_8_4.js', 'picker.css', 'renderer.js', 'showcase.mp4', 'tomatoes.webp',
    'umami.bin', 'walkthrough.en.vtt', 'walkthrough.mp4', 'worker.js',
  ];
  checkPublic(array_values(array_diff(scandir($directory), ['.', '..'])) === $allowed, 'Unexpected public file list');
  foreach ($allowed as $name) {
    $path = $directory . '/' . $name;
    checkPublic(is_file($path) && !is_link($path) && filesize($path) > 0, 'Invalid public file');
    if ($name === 'umami.bin') {
      $archive = unpackPublic($path);
      inspectArchive(stream_get_meta_data($archive)['uri']);
      continue;
    }
    if ($name === 'php.bin') {
      $stream = unpackPublic($path);
      checkPublic(fread($stream, 8) === "\x00asm\x01\x00\x00\x00", 'Unexpected PHP runtime');
    }
    else {
      $stream = fopen($path, 'rb');
    }
    $tail = '';
    while (!feof($stream)) {
      $chunk = $tail . fread($stream, 1024 * 1024);
      inspectBytes($chunk);
      $tail = substr($chunk, -4096);
    }
  }
}

if (realpath($argv[0]) === __FILE__) {
  set_error_handler(static function (): never {
    throw new AuditFailure('Unreadable or malformed artifact');
  });
  try {
    checkPublic($argc === 2, 'Expected one output directory');
    auditRelease($argv[1]);
    echo "Public sandbox privacy audit passed.\n";
  }
  catch (Throwable $error) {
    $reason = $error instanceof AuditFailure ? $error->getMessage() : 'Inspection failed';
    fwrite(STDERR, "Public sandbox audit failed. $reason.\n");
    exit(1);
  }
}
