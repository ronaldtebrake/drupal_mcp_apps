<?php

declare(strict_types=1);

// Run through Drush in the disposable build site. Browser PHP can read
// Drupal's AVIF derivatives, but its GD build cannot reliably encode them.
\Drupal::service('account_switcher')->switchTo(user_load_by_name('umami_demo'));
$catalog = \Drupal::service('openui_umami.catalog')->catalog()['recipes'];
$renderer = \Drupal::service('openui_umami.renderer');
$session = $renderer->start()['session_id'];
foreach ($catalog as $recipe) {
  if (preg_match('/pasta bake|watercress soup|quiche|pizza|green curry/i', $recipe['title'])) {
    $renderer->preview($session, [[
      'component' => 'openui_content:entity',
      'props' => ['entity_type' => 'node', 'entity_id' => $recipe['entity_id'], 'view_mode' => 'card'],
      'slots' => [],
    ]]);
  }
}
