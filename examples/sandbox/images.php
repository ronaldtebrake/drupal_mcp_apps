<?php

declare(strict_types=1);

// Run through Drush in the disposable build site. Browser PHP can read
// Drupal's AVIF derivatives, but its GD build cannot reliably encode them.
require __DIR__ . '/follow-up.php';
require \Drupal::service('extension.list.module')->getPath('openui_views') . '/examples/umami.php';

// These accounts exist only in the throwaway site inside the browser.
$role = \Drupal\user\Entity\Role::load('umami_demo');
foreach ([
  'query openui views', 'create openui drafts', 'create openui_collection content',
  'view own unpublished content', 'edit own openui_collection content',
  'edit any recipe content', 'use editorial transition publish',
] as $permission) {
  $role->grantPermission($permission);
}
$role->save();
$reader = \Drupal\user\Entity\Role::create(['id' => 'restricted_reader', 'label' => 'Restricted reader']);
$reader->grantPermission('use mcp apps composer')->save();
\Drupal\user\Entity\User::create([
  'name' => 'limited_reader', 'status' => 1, 'roles' => ['restricted_reader'],
])->save();
$unpublished = \Drupal\node\Entity\Node::load(4)->createDuplicate();
foreach ($unpublished->getTranslationLanguages(FALSE) as $language) {
  $unpublished->removeTranslation($language->getId());
}
$unpublished->setTitle('Unpublished test recipe')->setUnpublished()->set('moderation_state', 'draft')->save();
if ($unpublished->isPublished()) {
  throw new RuntimeException('The unpublished fixture must stay private.');
}
\Drupal::state()->set('umami.unpublished', (string) $unpublished->id());
\Drupal::service('account_switcher')->switchTo(user_load_by_name('umami_demo'));
$catalog = \Drupal::service('openui_umami.catalog')->catalog()['recipes'];
$renderer = \Drupal::service('openui_umami.renderer');
$session = $renderer->start()['session_id'];
// Reject changes in the stock content that would contradict the conversation.
foreach ([3 => ['Super easy vegetarian pasta bake', 25], 4 => ['Watercress soup', 30], 20 => ['Garlic mushrooms on toast', 10]] as $id => [$title, $minutes]) {
  if (($catalog[$id]['title'] ?? NULL) !== $title || ($catalog[$id]['total_minutes'] ?? NULL) !== $minutes) {
    throw new RuntimeException('The recorded recipe or time does not match the readable catalog.');
  }
}
foreach ($catalog as $recipe) {
  if (preg_match('/pasta bake|watercress soup|quiche|pizza|green curry|garlic mushrooms/i', $recipe['title'])) {
    $renderer->preview($session, [[
      'component' => 'openui_content:entity',
      'props' => ['entity_type' => 'node', 'entity_id' => $recipe['entity_id'], 'view_mode' => 'card'],
      'slots' => [],
    ]]);
  }
}
