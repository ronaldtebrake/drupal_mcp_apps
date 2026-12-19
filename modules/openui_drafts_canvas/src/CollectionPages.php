<?php

declare(strict_types=1);

namespace Drupal\openui_drafts_canvas;

use Drupal\canvas\AutoSave\AutoSaveManager;
use Drupal\canvas\Entity\Component;
use Drupal\canvas\Entity\Page;
use Drupal\canvas\Plugin\Field\FieldType\ComponentTreeItem;
use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Database\Connection;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\node\NodeInterface;
use Drupal\openui_canvas\Cards;

/**
 * Hands a reviewed collection to Canvas without storing preview markup.
 */
final class CollectionPages {

  private const FIELD = 'field_openui_items';

  public function __construct(
    private readonly EntityTypeManagerInterface $entities,
    private readonly Cards $cards,
    private readonly AccountInterface $currentUser,
    private readonly Connection $database,
    private readonly AutoSaveManager $autoSave,
  ) {}

  /**
   * Only an owning editor may hand off an unpublished collection.
   */
  public function access(NodeInterface $node, AccountInterface $account): AccessResultInterface {
    $allowed = $node->bundle() === 'openui_collection' && !$node->isNew()
      && !$node->isPublished() && $node->hasField(self::FIELD)
      && $node->getOwnerId() == $account->id() && $account->isAuthenticated();
    $access = AccessResult::allowedIf($allowed)->addCacheableDependency($node)->cachePerUser();
    if (!$allowed) {
      return $access;
    }
    return $access
      ->andIf(AccessResult::allowedIfHasPermissions($account, [
        'access content',
        'create openui drafts',
        'render openui content',
        'use mcp apps composer',
        Page::EDIT_PERMISSION,
      ]))
      ->andIf($this->entities->getAccessControlHandler(Page::ENTITY_TYPE_ID)->createAccess(NULL, $account, [], TRUE))
      ->andIf($node->access('view', $account, TRUE))
      ->andIf($node->access('update', $account, TRUE))
      ->andIf($node->get('title')->access('view', $account, TRUE))
      ->andIf($node->get(self::FIELD)->access('view', $account, TRUE));
  }

  /**
   * Reads the current stored revision, never an unsaved list from a client.
   *
   * @return array{title: string, langcode: string, revision: string, items: list<array{id: int, title: string, mode: string}>}
   *   The page title and ordered cards for confirmation.
   */
  public function review(NodeInterface $collection): array {
    $stored = $collection->isNew() ? NULL : $this->entities->getStorage('node')->loadUnchanged($collection->id());
    $langcode = $collection->language()->getId();
    if (!$stored instanceof NodeInterface || !$stored->hasTranslation($langcode)) {
      throw new \InvalidArgumentException('Save the collection before creating a page.');
    }
    $draft = $stored->getTranslation($langcode);
    if (!$this->access($draft, $this->currentUser)->isAllowed() || $draft->getRevisionId() != $collection->getRevisionId()) {
      throw new \InvalidArgumentException('Reopen an editable collection draft that you own.');
    }
    $component = $this->entities->getStorage('component')->load(Cards::COMPONENT_ID);
    if (!$component instanceof Component || !$component->status()) {
      throw new \InvalidArgumentException('Enable the OpenUI content card in Drupal Canvas.');
    }
    $references = $draft->get(self::FIELD);
    if ($references->isEmpty() || count($references) > 20) {
      throw new \InvalidArgumentException('Choose between 1 and 20 distinct content cards.');
    }
    $items = [];
    foreach ($references as $reference) {
      $id = (int) $reference->get('target_id')->getValue();
      $card = $this->cards->resolve($id, 'card') ?? $this->cards->resolve($id, 'teaser');
      if (!$card || $card[0]->bundle() === 'openui_collection' || isset($items[$id])) {
        throw new \InvalidArgumentException('Each card must reference different published, readable content with an approved card or teaser display.');
      }
      [$node, $mode] = $card;
      $items[$id] = ['id' => $id, 'title' => $node->getTitle(), 'mode' => $mode];
    }
    return [
      'title' => $draft->getTitle(),
      'langcode' => $langcode,
      'revision' => (string) $draft->getRevisionId(),
      'items' => array_values($items),
    ];
  }

  /**
   * Creates an unpublished, independently editable page on user confirmation.
   */
  public function create(NodeInterface $collection, ?string $expectedDigest = NULL): Page {
    $review = $this->review($collection);
    if ($expectedDigest !== NULL && !hash_equals(self::digest($review), $expectedDigest)) {
      throw new \InvalidArgumentException('The collection changed. Review it again.');
    }
    $tree = [];
    foreach ($review['items'] as $item) {
      $tree[] = $this->cards->component($item['id'], $item['mode']);
    }
    /** @var \Drupal\canvas\Entity\Page $page */
    $page = $this->entities->getStorage(Page::ENTITY_TYPE_ID)->create([
      'title' => $review['title'],
      'owner' => $this->currentUser->id(),
      'langcode' => $review['langcode'],
      'status' => FALSE,
      'components' => $tree,
    ]);
    return $this->save($page);
  }

  /**
   * Detects a change between rendering and submitting the confirmation form.
   */
  public static function digest(array $review): string {
    return hash('sha256', json_encode($review, JSON_THROW_ON_ERROR));
  }

  /**
   * Reads a flat, editable card page for hosts without the full Canvas editor.
   *
   * @return list<array{uuid: string, id: string}>
   *   Component identities and current node identifiers in document order.
   */
  public function items(Page $page): array {
    if (!$this->editable($page) || !$page->get('components')->access('view')
      || $page->getComponentTree()->isEmpty() || count($page->getComponentTree()) > 20) {
      throw new \InvalidArgumentException('Open an editable, unpublished Canvas card page that you own.');
    }
    $items = [];
    foreach ($page->getComponentTree() as $item) {
      if (!$item instanceof ComponentTreeItem) {
        throw new \InvalidArgumentException('Invalid Canvas component.');
      }
      $inputs = $item->getInputs();
      if ($item->getComponentId() !== Cards::COMPONENT_ID || $item->getParentUuid() !== NULL
        || !$this->cards->resolve((int) ($inputs['node_id'] ?? 0), (string) ($inputs['view_mode'] ?? ''))) {
        throw new \InvalidArgumentException('Use the full Canvas editor for this page.');
      }
      $items[] = ['uuid' => $item->getUuid(), 'id' => (string) $inputs['node_id']];
    }
    return $items;
  }

  /**
   * Permutes existing components only. Never accepts arbitrary page inputs.
   */
  public function reorder(Page $page, array $orderedUuids, int $expectedRevision): Page {
    $stored = $page->isNew() ? NULL : $this->entities->getStorage(Page::ENTITY_TYPE_ID)->loadUnchanged($page->id());
    if (!$stored instanceof Page || (int) $stored->getRevisionId() !== $expectedRevision
      || !$stored->isDefaultTranslation() || count($stored->getTranslationLanguages()) !== 1
      || !$this->autoSave->getAutoSaveEntity($stored, TRUE)->isEmpty()) {
      throw new \InvalidArgumentException('The page changed. Reopen it in Drupal Canvas.');
    }
    $cards = $this->items($stored);
    $components = array_combine(array_column($cards, 'uuid'), $stored->getComponentTree()->getValue());
    if (!array_is_list($orderedUuids) || count($orderedUuids) !== count($components)) {
      throw new \InvalidArgumentException('Reorder every existing card exactly once.');
    }
    $order = [];
    foreach ($orderedUuids as $uuid) {
      if (!is_string($uuid) || !isset($components[$uuid])) {
        throw new \InvalidArgumentException('Reorder every existing card exactly once.');
      }
      $order[] = $components[$uuid];
      unset($components[$uuid]);
    }
    $stored->setComponentTree($order);
    $stored->setNewRevision();
    return $this->save($stored);
  }

  /**
   * Checks the page rights independently of its source collection.
   */
  private function editable(Page $page): bool {
    return $this->currentUser->isAuthenticated() && $this->currentUser->hasPermission('create openui drafts')
      && $this->currentUser->hasPermission('render openui content') && $this->currentUser->hasPermission('use mcp apps composer')
      && !$page->isPublished() && $page->getOwnerId() == $this->currentUser->id()
      && $page->access('view') && $page->access('update') && $page->get('components')->access('edit');
  }

  /**
   * Rolls back if another module publishes the page or changes ownership.
   */
  private function save(Page $page): Page {
    if (!$this->editable($page) || count($page->validate())) {
      throw new \InvalidArgumentException('The Canvas draft is invalid or cannot be edited.');
    }
    $transaction = $this->database->startTransaction();
    try {
      $page->setRevisionUserId($this->currentUser->id());
      $page->save();
      if (!$this->editable($page)) {
        throw new \InvalidArgumentException('The Canvas page must remain an editable, unpublished draft.');
      }
      return $page;
    }
    catch (\Throwable $error) {
      $transaction->rollBack();
      throw $error;
    }
  }

}
