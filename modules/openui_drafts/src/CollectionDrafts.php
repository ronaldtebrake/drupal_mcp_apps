<?php

declare(strict_types=1);

namespace Drupal\openui_drafts;

use Drupal\Component\Datetime\TimeInterface;
use Drupal\Core\Database\Connection;
use Drupal\Core\Entity\EntityRepositoryInterface;
use Drupal\Core\Entity\EntityTypeManagerInterface;
use Drupal\Core\Session\AccountProxyInterface;
use Drupal\node\NodeInterface;
use Drupal\openui\ComponentCatalog;
use Drupal\openui\ComposerSessions;
use Drupal\openui\Composition;

/**
 * Moves reviewed node references from one account's preview to a new draft.
 *
 * Only trusted host code calls this service. Neither model actions nor preview
 * requests can save content. Review and creation must be separate user steps.
 */
final class CollectionDrafts {

  private const BUNDLE = 'openui_collection';
  private const FIELD = 'field_openui_items';
  private const REVIEW_TTL = 600;

  public function __construct(
    private readonly ComposerSessions $sessions,
    private readonly ComponentCatalog $catalog,
    private readonly Composition $composition,
    private readonly EntityTypeManagerInterface $entities,
    private readonly EntityRepositoryInterface $repository,
    private readonly AccountProxyInterface $account,
    private readonly TimeInterface $time,
    private readonly Connection $database,
  ) {}

  /**
   * Reopens an editor's menu using the current, accessible source revisions.
   *
   * The host chooses the display and library and renders the returned IDs
   * through the normal renderer. No previously captured HTML is replayed.
   *
   * @return array{id: string, revision: string, title: string, published: false, ids: list<string>}
   *   Current ordered selection. Display the title as plain text.
   */
  public function snapshot(string $id, string $viewMode = 'card', ?string $library = NULL): array {
    if (!$this->account->isAuthenticated() || !$this->account->hasPermission('create openui drafts')
      || !$this->account->hasPermission('use mcp apps composer') || !$this->account->hasPermission('render openui content')
      || !preg_match('/^[1-9][0-9]{0,18}$/D', $id)) {
      throw new \InvalidArgumentException('Cannot open this collection.');
    }
    $storage = $this->entities->getStorage('node');
    $source = $storage->loadUnchanged($id);
    $draft = $source ? $this->repository->getTranslationFromContext($source) : NULL;
    if (!$draft instanceof NodeInterface || $draft->bundle() !== self::BUNDLE || $draft->isPublished()
      || $draft->getOwnerId() != $this->account->id() || !$draft->access('view') || !$draft->access('update')
      || !$draft->get('title')->access('view') || !$draft->hasField(self::FIELD)
      || !$draft->get(self::FIELD)->access('view') || $draft->get(self::FIELD)->isEmpty() || count($draft->get(self::FIELD)) > 20) {
      throw new \InvalidArgumentException('Cannot open this collection.');
    }
    $ids = $tree = [];
    foreach ($draft->get(self::FIELD)->getValue() as $reference) {
      $target = (string) ($reference['target_id'] ?? '');
      if (!preg_match('/^[1-9][0-9]{0,18}$/D', $target)) {
        throw new \InvalidArgumentException('A referenced item is missing.');
      }
      $source = $storage->load($target);
      $node = $source ? $this->repository->getTranslationFromContext($source) : NULL;
      if (!$node instanceof NodeInterface || $node->bundle() === self::BUNDLE || !$node->isPublished()
        || !$node->access('view') || !$node->get('title')->access('view') || in_array($target, $ids, TRUE)) {
        throw new \InvalidArgumentException('The collection requires accessible published content.');
      }
      $ids[] = $target;
      $tree[] = [
        'component' => 'openui_content:entity',
        'props' => ['entity_type' => 'node', 'entity_id' => $target, 'view_mode' => $viewMode],
      ];
    }
    $this->composition->renderArray($this->composition->validate($tree, library: $library));
    return [
      'id' => (string) $draft->id(),
      'revision' => (string) $draft->getRevisionId(),
      'title' => $draft->getTitle(),
      'published' => FALSE,
      'ids' => $ids,
    ];
  }

  /**
   * Returns a plain-text summary and a single-use token for the current user.
   *
   * The library must match the one selected by trusted code when opening the
   * preview. No client-supplied tree or entity list is accepted.
   *
   * @return array{title: string, items: list<array{id: string, title: string}>, token: string}
   *   Display the title and item labels as plain text in the host.
   */
  public function review(string $sessionId, string $title, ?string $library = NULL): array {
    return $this->sessions->synchronized($sessionId, function (array $session) use ($sessionId, $title, $library): array {
      // A replacement review invalidates its predecessor, even on failure.
      if (isset($session['draft_review'])) {
        unset($session['draft_review']);
        $this->sessions->put($sessionId, $session);
      }
      $title = trim($title);
      if ($title === '' || mb_strlen($title) > 255 || preg_match('/[<>\p{C}]/u', $title) !== 0) {
        throw new \InvalidArgumentException('Use a plain text title of 1 to 255 characters.');
      }
      [, $items, $fingerprint] = $this->prepare($session, $title, $library);
      $token = bin2hex(random_bytes(24));
      $session['draft_review'] = [
        'token_hash' => hash('sha256', $token),
        'expires' => $this->time->getCurrentTime() + self::REVIEW_TTL,
        'title' => $title,
        'fingerprint' => $fingerprint,
      ];
      $this->sessions->put($sessionId, $session);
      return ['title' => $title, 'items' => $items, 'token' => $token];
    });
  }

  /**
   * Consumes the confirmation for exactly one reviewed preview and title.
   */
  public function create(string $sessionId, string $token, ?string $library = NULL): NodeInterface {
    return $this->sessions->synchronized($sessionId, function (array $session) use ($sessionId, $token, $library): NodeInterface {
      $review = $session['draft_review'] ?? NULL;
      if (!$review || $review['expires'] <= $this->time->getCurrentTime() || !hash_equals($review['token_hash'], hash('sha256', $token))) {
        throw new \InvalidArgumentException('Review the collection before creating a draft.');
      }
      // Consume before validation and save. A failed operation requires review.
      unset($session['draft_review']);
      $this->sessions->put($sessionId, $session);
      [$draft, , $fingerprint] = $this->prepare($session, $review['title'], $library);
      if ($review['fingerprint'] !== $fingerprint) {
        throw new \InvalidArgumentException('The preview or its content changed. Review the collection again.');
      }

      // Roll back if site hooks turn the draft into published content.
      $transaction = $this->database->startTransaction();
      try {
        $draft->save();
        if ($draft->isPublished() || $draft->getOwnerId() != $this->account->id() || !$draft->access('view') || !$draft->access('update')) {
          throw new \InvalidArgumentException('The collection must remain an editable unpublished draft.');
        }
      }
      catch (\Throwable $error) {
        $transaction->rollBack();
        throw $error;
      }
      return $draft;
    });
  }

  /**
   * Revalidates preview scope, bindings, node access and reference constraints.
   *
   * @return array{0: \Drupal\node\NodeInterface, 1: list<array{id: string, title: string}>, 2: string}
   *   Unstored draft, ordered review items and a digest of their identities.
   */
  private function prepare(array $session, string $title, ?string $library): array {
    if (!$this->account->isAuthenticated() || !$this->account->hasPermission('create openui drafts')
      || !$this->account->hasPermission('use mcp apps composer') || !$this->account->hasPermission('render openui content')
      || !$this->entities->getAccessControlHandler('node')->createAccess(self::BUNDLE, $this->account)) {
      throw new \InvalidArgumentException('Collection creation is not permitted.');
    }
    if (empty($session['revision']) || ($session['scope'] ?? NULL) !== $this->catalog->scopeKey($library)) {
      throw new \InvalidArgumentException('Render this preview again before reviewing a collection.');
    }
    $tree = $this->composition->validate($session['tree'], library: $library);
    $ids = [];
    $this->collect($tree, $ids);
    if (!$ids || count($ids) > 20) {
      throw new \InvalidArgumentException('Choose a preview with 1 to 20 different cards.');
    }
    // Use the renderer's own binding checks for view modes and individual
    // fields. No render array, model text or HTML is serialized into the node.
    $this->composition->renderArray($tree);
    $storage = $this->entities->getStorage('node');
    $items = $versions = [];
    foreach ($ids as $id) {
      $source = $storage->load($id);
      $node = $source ? $this->repository->getTranslationFromContext($source) : NULL;
      if (!$node instanceof NodeInterface || $node->bundle() === self::BUNDLE || !$node->isPublished()
        || !$node->access('view', $this->account) || !$node->get('title')->access('view', $this->account)) {
        throw new \InvalidArgumentException('The collection requires accessible published content.');
      }
      $items[] = ['id' => $id, 'title' => $node->getTitle()];
      $versions[] = [$node->uuid(), $node->getRevisionId(), $node->language()->getId(), $node->getChangedTime()];
    }

    /** @var \Drupal\node\NodeInterface $draft */
    $draft = $storage->create([
      'type' => self::BUNDLE,
      'title' => $title,
      'uid' => $this->account->id(),
      'status' => FALSE,
      'promote' => FALSE,
      self::FIELD => array_column($items, 'id'),
    ]);
    if (!$draft->hasField(self::FIELD) || !$draft->access('view') || !$draft->access('update')
      || !$draft->get('title')->access('edit') || !$draft->get(self::FIELD)->access('edit') || count($draft->validate())) {
      throw new \InvalidArgumentException('The collection cannot be saved with these references.');
    }
    $data = [$session['revision'], $draft->language()->getId(), $items, $versions];
    return [$draft, $items, hash('sha256', json_encode($data, JSON_THROW_ON_ERROR))];
  }

  /**
   * Collects card identities in display order, ignoring repeated field details.
   */
  private function collect(array $tree, array &$ids): void {
    foreach ($tree as $component) {
      if ($component['component'] === 'openui_content:columns') {
        foreach (['first', 'second'] as $slot) {
          $this->collect($component['slots'][$slot] ?? [], $ids);
        }
        continue;
      }
      $props = $component['props'];
      if ($component['component'] === 'openui_content:field') {
        continue;
      }
      if ($component['component'] !== 'openui_content:entity' || $props['entity_type'] !== 'node' || !preg_match('/^[1-9][0-9]*$/D', $props['entity_id'])) {
        throw new \InvalidArgumentException('Use only node cards, columns and field details for a collection.');
      }
      $ids[$props['entity_id']] = $props['entity_id'];
    }
  }

}
