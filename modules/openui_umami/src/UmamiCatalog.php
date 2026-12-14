<?php

declare(strict_types=1);

namespace Drupal\openui_umami;

use Drupal\Core\Config\ConfigFactoryInterface;
use Drupal\Core\Entity\EntityRepositoryInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\File\FileUrlGeneratorInterface;
use Drupal\Core\Session\AccountProxyInterface;
use Drupal\file\FileInterface;
use Drupal\node\NodeInterface;

/** Supplies a bounded, access-checked snapshot of actual published recipes. */
final class UmamiCatalog {

  public const FIELDS = ['field_summary', 'field_preparation_time', 'field_cooking_time', 'field_number_of_servings', 'field_difficulty', 'field_ingredients'];

  public function __construct(
    private readonly EntityTypeManagerInterface $entities,
    private readonly EntityRepositoryInterface $repository,
    private readonly AccountProxyInterface $account,
    private readonly ConfigFactoryInterface $config,
    private readonly FileUrlGeneratorInterface $files,
    private readonly UmamiAccess $access,
  ) {}

  public function catalog(): array {
    $this->access->assertAllowed();
    $storage = $this->entities->getStorage('node');
    $ids = $storage->getQuery()->accessCheck(TRUE)->condition('type', 'recipe')->condition('status', 1)->sort('nid')->range(0, 24)->execute();
    $recipes = [];
    foreach ($storage->loadMultiple($ids) as $node) {
      $node = $this->repository->getTranslationFromContext($node);
      if (!$node instanceof NodeInterface || !$node->isPublished() || !$node->access('view', $this->account) || !$node->get('title')->access('view', $this->account)) {
        continue;
      }
      $id = (string) $node->id();
      $recipe = ['entity_id' => $id, 'title' => mb_substr($node->label(), 0, 300), 'url' => $node->toUrl('canonical')->toString()];
      foreach (self::FIELDS as $field) {
        if (!$node->hasField($field) || !$node->get($field)->access('view', $this->account) || $node->get($field)->isEmpty()) {
          continue;
        }
        $items = $node->get($field)->getValue();
        $name = match ($field) {
          'field_preparation_time' => 'preparation_minutes',
          'field_cooking_time' => 'cooking_minutes',
          'field_number_of_servings' => 'servings',
          default => substr($field, 6),
        };
        if (in_array($name, ['preparation_minutes', 'cooking_minutes', 'servings'], TRUE)) {
          if (is_numeric($items[0]['value'] ?? NULL)) {
            $recipe[$name] = max(0, (int) $items[0]['value']);
          }
        }
        elseif ($name === 'ingredients') {
          $recipe[$name] = array_map(fn(array $item): string => $this->plain($item['value'] ?? '', 200), array_slice($items, 0, 16));
        }
        else {
          $recipe[$name] = $this->plain($items[0]['value'] ?? '', $name === 'summary' ? 800 : 100);
        }
      }
      if (isset($recipe['preparation_minutes'], $recipe['cooking_minutes'])) {
        $recipe['total_minutes'] = $recipe['preparation_minutes'] + $recipe['cooking_minutes'];
      }
      $recipe['categories'] = $this->categories($node);
      if ($image = $this->image($node)) {
        $recipe['image'] = $image;
      }
      $recipes[$id] = $recipe;
    }
    return ['site' => ['title' => (string) $this->config->get('system.site')->get('name')], 'recipes' => $recipes];
  }

  /** Select only IDs from the current readable, published recipe snapshot. */
  public function select(array $ids): array {
    if (!array_is_list($ids) || count($ids) > 12 || count(array_unique($ids, SORT_REGULAR)) !== count($ids)) {
      throw new \InvalidArgumentException('Select at most 12 distinct recipe IDs.');
    }
    $recipes = $this->catalog()['recipes'];
    $selected = [];
    foreach ($ids as $id) {
      if (!is_string($id) || !preg_match('/^[1-9][0-9]{0,18}$/D', $id) || !isset($recipes[$id])) {
        throw new \InvalidArgumentException('Select a readable, published recipe from this site.');
      }
      $selected[$id] = $recipes[$id];
    }
    return $selected;
  }

  private function plain(string $value, int $limit): string {
    return mb_substr(trim(html_entity_decode(strip_tags($value), ENT_QUOTES | ENT_HTML5, 'UTF-8')), 0, $limit);
  }

  /** Category labels remain subject to the same field and entity access. */
  private function categories(NodeInterface $node): array {
    if (!$node->hasField('field_recipe_category')) {
      return [];
    }
    $items = $node->get('field_recipe_category');
    if ($items->getFieldDefinition()->getType() !== 'entity_reference' || !$items->access('view', $this->account)) {
      return [];
    }
    $labels = [];
    foreach (array_slice($items->referencedEntities(), 0, 8) as $term) {
      $term = $this->repository->getTranslationFromContext($term);
      if ($term->getEntityTypeId() === 'taxonomy_term' && $term->access('view', $this->account) && $term->get('name')->access('view', $this->account)) {
        $labels[] = $this->plain($term->label(), 100);
      }
    }
    return array_values(array_unique($labels));
  }

  /** Image URLs are metadata only; the native entity renderer owns rendering. */
  private function image(NodeInterface $node): ?array {
    if (!$node->hasField('field_media_image') || !$node->get('field_media_image')->access('view', $this->account)) {
      return NULL;
    }
    $media = $node->get('field_media_image')->entity;
    if (!$media || !$media->access('view', $this->account) || !$media->hasField('field_media_image') || !$media->get('field_media_image')->access('view', $this->account)) {
      return NULL;
    }
    $image = $media->get('field_media_image')->first();
    $file = $image?->entity;
    if (!$file instanceof FileInterface || !str_starts_with($file->getFileUri(), 'public://') || !$file->access('view', $this->account)) {
      return NULL;
    }
    return ['url' => $this->files->generateString($file->getFileUri()), 'alt' => $this->plain((string) ($image->alt ?? ''), 300)];
  }

}
