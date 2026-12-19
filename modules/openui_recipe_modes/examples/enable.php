<?php

/**
 * @file
 * Explicitly opts an Umami site into the four recipe entity bindings.
 */

declare(strict_types=1);

use Drupal\openui_recipe_modes\RecipeModes;

// Keep single-field permissions separate from the new full-entity displays.
$config = \Drupal::configFactory()->getEditable('openui_content.settings');
$bindings = $config->get('bindings') ?? [];
$missing = RecipeModes::MODES;
foreach ($bindings as $binding) {
  if (($binding['entity_type'] ?? NULL) === 'node' && ($binding['bundle'] ?? NULL) === 'recipe') {
    $missing = array_diff($missing, $binding['view_modes'] ?? []);
  }
}
foreach (RecipeModes::MODES as $mode) {
  RecipeModes::checkDisplay($mode);
}
if ($missing) {
  $bindings[] = [
    'entity_type' => 'node',
    'bundle' => 'recipe',
    'view_modes' => array_values($missing),
    'fields' => [],
  ];
  $config->set('bindings', $bindings)->save();
}
