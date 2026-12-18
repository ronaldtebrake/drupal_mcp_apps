<?php

declare(strict_types=1);

namespace Drupal\openui_umami;

use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\openui\ComponentCatalog;
use Drupal\openui\Composer;
use Drupal\openui\ComposerSessions;

/** Restricts generated layouts to the account's published recipe snapshot. */
final class UmamiRenderer {

  public function __construct(
    private readonly Composer $composer,
    private readonly ComposerSessions $sessions,
    private readonly ComponentCatalog $components,
    private readonly UmamiCatalog $catalog,
    private readonly UmamiAccess $access,
    private readonly UmamiModelInterface $model,
    private readonly ConfigFactoryInterface $config,
    private readonly UmamiExamples $examples,
  ) {}

  public function start(string $theme = ''): array {
    $this->access->assertAllowed();
    $content = $this->catalog->catalog();
    $recipes = $content['recipes'];
    $opened = $this->composer->open('Ask this site', $theme ?: $this->config->get('system.theme')->get('default'), '');
    $id = $opened['ui']['session_id'];
    $session = $this->sessions->get($id);
    $session['tree'] = [];
    $session['program'] = '';
    $session['umami_entity_ids'] = array_map('strval', array_keys($recipes));
    $this->sessions->put($id, $session);
    $content['recipes'] = array_map(static fn(array $recipe): array => array_intersect_key($recipe, array_flip(['entity_id', 'title', 'url'])), $recipes);
    return $session + [
      'session_id' => $id,
      'catalog' => $this->components->list('openui_content'),
      'generation' => $this->model->status(),
      'navigation' => [],
      'entity_ids' => [],
      'example' => $this->examples->build($recipes),
      'umami_config' => ['catalog' => $content],
    ];
  }

  public function preview(string $sessionId, array $tree): array {
    $session = $this->assertSession($sessionId);
    $count = 0;
    $ids = [];
    $this->validate($tree, $session['umami_entity_ids'], $ids, 0, $count);
    $ids = array_values(array_unique($ids));
    // Recheck publication and access on every preview, not just at bootstrap.
    $this->catalog->select($ids);
    return $this->composer->preview($sessionId, $tree, ['openui_umami/columns'])['ui'] + ['entity_ids' => $ids];
  }

  public function asset(string $sessionId, string $assetId, int $offset): array {
    $this->assertSession($sessionId);
    return $this->composer->asset($sessionId, $assetId, $offset)['ui'];
  }

  private function assertSession(string $id): array {
    $this->access->assertAllowed();
    $session = $this->sessions->get($id);
    if (!isset($session['umami_entity_ids'])) {
      throw new \InvalidArgumentException('Start a recipe preview before rendering.');
    }
    return $session;
  }

  private function validate(array $tree, array $allowedIds, array &$ids, int $depth, int &$count): void {
    if (!array_is_list($tree) || $depth > 4) {
      throw new \InvalidArgumentException('Use an ordered recipe composition with at most 4 nesting levels.');
    }
    foreach ($tree as $node) {
      if (++$count > 40 || !is_array($node) || array_diff(array_keys($node), ['component', 'props', 'slots']) || !is_string($node['component'] ?? NULL) || !is_array($node['props'] ?? []) || !is_array($node['slots'] ?? [])) {
        throw new \InvalidArgumentException('Use at most 40 content components with JSON props and named slots.');
      }
      $props = $node['props'] ?? [];
      $slots = $node['slots'] ?? [];
      if ($node['component'] === 'openui_content:columns') {
        if ($props || array_diff(array_keys($slots), ['first', 'second'])) {
          throw new \InvalidArgumentException('Use the native columns layout with first and second slots.');
        }
        foreach ($slots as $children) {
          if (!is_array($children)) {
            throw new \InvalidArgumentException('Layout slots contain ordered component lists.');
          }
          $this->validate($children, $allowedIds, $ids, $depth + 1, $count);
        }
        continue;
      }
      if (!in_array($node['component'], ['openui_content:entity', 'openui_content:field'], TRUE) || $slots || ($props['entity_type'] ?? NULL) !== 'node' || !is_string($props['entity_id'] ?? NULL) || !in_array($props['entity_id'], $allowedIds, TRUE)) {
        throw new \InvalidArgumentException('Use published recipe IDs from this preview and native content bindings.');
      }
      $entity = $node['component'] === 'openui_content:entity';
      $keys = $entity ? ['entity_type', 'entity_id', 'view_mode'] : ['entity_type', 'entity_id', 'view_mode', 'field_name'];
      // The optional displays must also be enabled in the site's bindings.
      $modes = $entity ? ['card', 'openui_guest', 'openui_kitchen', 'openui_shopping', 'openui_print'] : ['full'];
      if (array_diff(array_keys($props), $keys) || !in_array($props['view_mode'] ?? NULL, $modes, TRUE) || (!$entity && !in_array($props['field_name'] ?? NULL, UmamiCatalog::FIELDS, TRUE))) {
        throw new \InvalidArgumentException('Render recipe cards and approved native fields without model-authored facts.');
      }
      $ids[] = $props['entity_id'];
    }
  }

}
