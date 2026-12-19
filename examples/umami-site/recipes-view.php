<?php

/**
 * @file
 * Installs one read-only recipe View in a freshly provisioned Umami demo.
 */

declare(strict_types=1);

use Drupal\views\Entity\View;

// This script belongs in the build step, outside the browser request handler.
(static function (): void {
  $config = \Drupal::configFactory()->getEditable('openui_views.settings');
  if (View::load('openui_recipes') || $config->get('queries.quick_recipes')) {
    throw new \RuntimeException('This demo query is already configured.');
  }
  $filters = [
    'status' => [
      'id' => 'status',
      'table' => 'node_field_data',
      'field' => 'status',
      'plugin_id' => 'boolean',
      'value' => '1',
      'group' => 1,
    ],
    'type' => [
      'id' => 'type',
      'table' => 'node_field_data',
      'field' => 'type',
      'plugin_id' => 'bundle',
      'value' => ['recipe' => 'recipe'],
      'group' => 1,
    ],
    'default_langcode' => [
      'id' => 'default_langcode',
      'table' => 'node_field_data',
      'field' => 'default_langcode',
      'plugin_id' => 'boolean',
      'value' => '1',
      'group' => 1,
    ],
    'field_preparation_time_value' => [
      'id' => 'field_preparation_time_value',
      'table' => 'node__field_preparation_time',
      'field' => 'field_preparation_time_value',
      'plugin_id' => 'numeric',
      'operator' => '<=',
      'value' => ['value' => '10'],
      'group' => 1,
      'exposed' => TRUE,
      'expose' => [
        'identifier' => 'minutes',
        'label' => 'Prep time (minutes)',
        'required' => TRUE,
        'use_operator' => FALSE,
        'remember' => FALSE,
      ],
    ],
  ];
  // Discover options at request time, including the current taxonomy labels.
  // The minimal example also works on a site with only the integer field.
  $definitions = \Drupal::service('entity_field.manager')->getFieldDefinitions('node', 'recipe');
  if (isset($definitions['field_difficulty'], $definitions['field_recipe_category'])) {
    $filters['field_difficulty_value'] = [
      'id' => 'field_difficulty_value',
      'table' => 'node__field_difficulty',
      'field' => 'field_difficulty_value',
      'plugin_id' => 'list_field',
      'operator' => 'or',
      'value' => [],
      'group' => 1,
      'exposed' => TRUE,
      'expose' => [
        'identifier' => 'difficulty',
        'label' => 'Difficulty',
        'required' => FALSE,
        'multiple' => FALSE,
      ],
    ];
    $filters['field_recipe_category_target_id'] = [
      'id' => 'field_recipe_category_target_id',
      'table' => 'node__field_recipe_category',
      'field' => 'field_recipe_category_target_id',
      'plugin_id' => 'taxonomy_index_tid',
      'operator' => 'or',
      'value' => [],
      'type' => 'select',
      'limit' => TRUE,
      'vid' => 'recipe_category',
      'group' => 1,
      'exposed' => TRUE,
      'expose' => [
        'identifier' => 'category',
        'label' => 'Category',
        'required' => FALSE,
        'multiple' => FALSE,
      ],
    ];
    // Extend only the disposable demo's binding for this new filter.
    $policy = \Drupal::configFactory()->getEditable('openui_content.settings');
    foreach ($policy->get('bindings') ?? [] as $key => $binding) {
      if ($binding['entity_type'] === 'node' && $binding['bundle'] === 'recipe'
        && in_array('field_difficulty', $binding['fields'], TRUE)
        && !in_array('field_recipe_category', $binding['fields'], TRUE)) {
        $policy->set("bindings.$key.fields", [...$binding['fields'], 'field_recipe_category'])->save();
      }
    }
  }
  // Keep the View limited to the six editable recipes in the demo.
  foreach ([1, 3, 4, 6, 7, 20] as $id) {
    $filters['nid_' . $id] = [
      'id' => 'nid_' . $id,
      'table' => 'node_field_data',
      'field' => 'nid',
      'plugin_id' => 'numeric',
      'operator' => '=',
      'value' => ['value' => (string) $id],
      'group' => 2,
    ];
  }
  View::create([
    'id' => 'openui_recipes',
    'label' => 'OpenUI recipes by preparation time',
    'module' => 'views',
    'status' => TRUE,
    'base_table' => 'node_field_data',
    'base_field' => 'nid',
    'display' => [
      'default' => [
        'id' => 'default',
        'display_title' => 'Quick recipes',
        'display_plugin' => 'default',
        'position' => 0,
        'display_options' => [
          'access' => ['type' => 'perm', 'options' => ['perm' => 'access content']],
          'cache' => ['type' => 'none'],
          'pager' => ['type' => 'some', 'options' => ['items_per_page' => 6]],
          'row' => ['type' => 'entity:node', 'options' => ['view_mode' => 'card']],
          'filters' => $filters,
          'filter_groups' => ['operator' => 'AND', 'groups' => [1 => 'AND', 2 => 'OR']],
          'sorts' => [
            'field_preparation_time_value' => [
              'id' => 'field_preparation_time_value',
              'table' => 'node__field_preparation_time',
              'field' => 'field_preparation_time_value',
              'plugin_id' => 'standard',
              'order' => 'ASC',
            ],
            'nid' => [
              'id' => 'nid',
              'table' => 'node_field_data',
              'field' => 'nid',
              'plugin_id' => 'standard',
              'order' => 'ASC',
            ],
          ],
        ],
      ],
    ],
  ])->save();
  $config->set('queries.quick_recipes', [
    'view' => 'openui_recipes',
    'display' => 'default',
    'bundle' => 'recipe',
    'view_mode' => 'card',
    'layout' => 'columns',
    'limit' => 6,
    'discover' => TRUE,
    'ranges' => [
      'minutes' => ['field' => 'field_preparation_time', 'min' => 1, 'max' => 120],
    ],
  ])->save();
})();
