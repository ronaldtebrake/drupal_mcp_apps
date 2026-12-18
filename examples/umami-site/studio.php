<?php

declare(strict_types=1);

// Called only on a fresh Umami installation from create.sh --studio.
// Keep the HTTP user separate from the browser fixture's recipe publisher.
use Drupal\user\Entity\Role;

$role = Role::load('umami_demo');
if (!$role || !is_file(dirname(DRUPAL_ROOT) . '/private/site.json')) {
  throw new RuntimeException('Run this helper only in a fresh disposable Umami demo.');
}
$modules = \Drupal::service('extension.list.module');
require $modules->getPath('openui_recipe_modes') . '/examples/enable.php';
require __DIR__ . '/../sandbox/follow-up.php';
require $modules->getPath('openui_views') . '/examples/umami.php';
foreach ([
  'query openui views', 'create openui drafts', 'create openui_collection content',
  'view own unpublished content', 'edit own openui_collection content',
  'create canvas_page', 'edit canvas_page',
] as $permission) {
  $role->grantPermission($permission);
}
$role->save();
