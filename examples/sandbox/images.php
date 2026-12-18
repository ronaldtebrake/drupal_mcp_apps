<?php

declare(strict_types=1);

// Run through Drush in the disposable build site. Browser PHP can read
// Drupal's AVIF derivatives, but its GD build cannot reliably encode them.
// Browser-only privileges for editing local fixture revisions.
$role = \Drupal\user\Entity\Role::load('umami_demo');
$role->grantPermission('edit any recipe content')->grantPermission('use editorial transition publish')->save();
$reader = \Drupal\user\Entity\Role::create(['id' => 'restricted_reader', 'label' => 'Restricted reader']);
$reader->grantPermission('use mcp apps composer')->save();
\Drupal\user\Entity\User::create([
  'name' => 'limited_reader', 'status' => 1, 'roles' => ['restricted_reader'],
])->save();
\Drupal::service('account_switcher')->switchTo(user_load_by_name('umami_demo'));
// The recipe renderer stays separate from both standalone OpenUI libraries.
// The original example keeps its eight components. Only live adds controls.
$elements = ['stack', 'card', 'card-header', 'stat', 'text-content', 'list-block', 'list-item', 'button'];
// Explicitly review the live library when adding new component providers.
$live = [
  'accordion', 'accordion-item', 'area-chart', 'bar-chart', 'button',
  'callout', 'card', 'card-grid', 'card-header', 'card-item',
  'card-text', 'carousel', 'check-box-group', 'chips', 'code-block',
  'date-picker', 'editable-table', 'entity-list', 'form', 'form-control',
  'horizontal-bar-chart', 'icon', 'icon-button', 'image', 'image-gallery',
  'inline-header', 'input', 'label', 'line-chart', 'list-block',
  'list-item', 'markdown', 'media-text', 'metric', 'modal',
  'option-cards', 'pie-chart', 'radar-chart', 'radial-chart', 'radio-group',
  'scatter-chart', 'select', 'separator', 'single-stacked-bar-chart', 'slider',
  'stack', 'stat', 'steps', 'steps-item', 'switch-group',
  'tab-item', 'table', 'tabs', 'tag', 'tag-block',
  'text-area', 'text-content',
];
\Drupal::configFactory()->getEditable('openui.settings')
  ->set('default_library', 'recipes')
  ->set('libraries', [
    'recipes' => [
      'label' => 'Umami recipes',
      'components' => ['openui_content:columns', 'openui_content:entity', 'openui_content:field'],
    ],
    'elements' => [
      'label' => 'OpenUI elements',
      'components' => array_map(static fn(string $id) => 'openui_elements:' . $id, $elements),
    ],
    'live' => [
      'label' => 'Live OpenUI elements',
      'components' => array_map(static fn(string $id) => 'openui_elements:' . $id, $live),
    ],
  ])->save();
$catalog = \Drupal::service('openui_umami.catalog')->catalog()['recipes'];
$renderer = \Drupal::service('openui_umami.renderer');
$session = $renderer->start()['session_id'];
// Reject changes in the stock content that would contradict the conversation.
foreach ([3 => ['Super easy vegetarian pasta bake', 25], 4 => ['Watercress soup', 30], 20 => ['Garlic mushrooms on toast', 10]] as $id => [$title, $minutes]) {
  if (($catalog[$id]['title'] ?? NULL) !== $title || ($catalog[$id]['total_minutes'] ?? NULL) !== $minutes) {
    throw new RuntimeException('The recorded recipe or time does not match the readable catalog.');
  }
}
// Every advertised recipe must work even when its photo isn't in the film.
foreach ($catalog as $recipe) {
  foreach (['card', 'openui_guest'] as $display) {
    $renderer->preview($session, [[
      'component' => 'openui_content:entity',
      'props' => ['entity_type' => 'node', 'entity_id' => $recipe['entity_id'], 'view_mode' => $display],
      'slots' => [],
    ]]);
  }
}
