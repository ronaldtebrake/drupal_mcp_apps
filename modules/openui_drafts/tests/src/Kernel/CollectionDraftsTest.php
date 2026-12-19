<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_drafts\Kernel;

use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Entity\Entity\EntityViewMode;
use Drupal\KernelTests\KernelTestBase;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\openui_drafts\CollectionDrafts;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Checks the two-step handoff of rendered content to editorial drafts.
 */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class CollectionDraftsTest extends KernelTestBase {
  use UserCreationTrait;

  private const PERMISSIONS = [
    'access content',
    'use mcp apps composer',
    'render openui content',
    'view own unpublished content',
    'edit own openui_collection content',
    'create openui drafts',
    'create openui_collection content',
  ];

  /**
   * Service under test.
   */
  private CollectionDrafts $drafts;

  /**
   * Preview belonging to the current editor.
   */
  private string $session;

  /**
   * First selected recipe.
   */
  private Node $main;

  /**
   * Second selected recipe.
   */
  private Node $soup;

  /**
   * {@inheritdoc}
   */
  protected bool $usesSuperUserAccessPolicy = FALSE;

  /**
   * {@inheritdoc}
   */
  protected static $modules = [
    'system',
    'user',
    'field',
    'text',
    'filter',
    'node',
    'file',
    'layout_discovery',
    'openui',
    'openui_content',
    'openui_drafts',
  ];

  /**
   * {@inheritdoc}
   */
  protected function setUp(): void {
    parent::setUp();
    foreach (['user', 'node', 'file'] as $type) {
      $this->installEntitySchema($type);
    }
    $this->installSchema('node', ['node_access']);
    $this->installConfig(['system', 'user', 'node', 'filter', 'file', 'openui', 'openui_content', 'openui_drafts']);
    $this->container->get('theme_installer')->install(['stark']);
    $this->setUpCurrentUser([], self::PERMISSIONS);
    NodeType::create(['type' => 'recipe', 'name' => 'Recipe'])->save();
    EntityViewMode::create(['id' => 'node.card', 'targetEntityType' => 'node', 'status' => TRUE, 'label' => 'Card'])->save();
    EntityViewDisplay::create(['targetEntityType' => 'node', 'bundle' => 'recipe', 'mode' => 'card', 'status' => TRUE])->save();
    $this->config('openui_content.settings')->set('bindings', [
      ['entity_type' => 'node', 'bundle' => 'recipe', 'view_modes' => ['card'], 'fields' => []],
    ])->save();
    $this->main = Node::create(['type' => 'recipe', 'title' => 'Pasta bake', 'status' => TRUE]);
    $this->main->save();
    $this->soup = Node::create(['type' => 'recipe', 'title' => 'Watercress soup', 'status' => TRUE]);
    $this->soup->save();
    $this->drafts = $this->container->get('openui_drafts.collection');
    $this->session = $this->container->get('openui.composer')->open('Dinner', 'stark', '')['ui']['session_id'];
  }

  /**
   * Renders both columns with a duplicate card, in reverse slot key order.
   */
  private function preview(): void {
    $card = static fn(Node $node): array => [
      'component' => 'openui_content:entity',
      'props' => ['entity_type' => 'node', 'entity_id' => (string) $node->id(), 'view_mode' => 'card'],
    ];
    $tree = [
      [
        'component' => 'openui_content:columns',
        'slots' => [
          'second' => [$card($this->soup), $card($this->main)],
          'first' => [$card($this->main)],
        ],
      ],
    ];
    $this->container->get('openui.composer')->preview($this->session, $tree);
  }

  /**
   * Only explicit confirmation persists a draft of ordered native references.
   */
  public function testEditableDraft(): void {
    $this->preview();
    $review = $this->drafts->review($this->session, ' Dinner for two ');
    $this->assertSame('Dinner for two', $review['title']);
    $this->assertSame(['Pasta bake', 'Watercress soup'], array_column($review['items'], 'title'));
    $this->assertSame(0, $this->countDrafts());
    $draft = $this->drafts->create($this->session, $review['token']);
    $this->assertFalse($draft->isPublished());
    $this->assertSame('Dinner for two', $draft->getTitle());
    $this->assertSame((int) $this->container->get('current_user')->id(), (int) $draft->getOwnerId());
    $this->assertTrue($draft->access('update'));
    $this->assertFalse($draft->get('status')->access('edit'));
    $this->assertFalse($draft->access('view', $this->createUser(['access content'])));
    $items = $draft->get('field_openui_items');
    $this->assertTrue($items->access('edit'));
    $this->assertSame([(int) $this->main->id(), (int) $this->soup->id()], array_map('intval', array_column($items->getValue(), 'target_id')));
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $this->assertSame(1, $this->countDrafts());
    $revision = $draft->getRevisionId();
    $draft->setNewRevision();
    $draft->setTitle('Friday dinner')->save();
    $this->assertNotSame($revision, $draft->getRevisionId());
    $this->assertFalse($draft->isPublished());
    $build = $this->container->get('entity_type.manager')->getViewBuilder('node')->view($draft);
    $output = (string) $this->container->get('renderer')->renderInIsolation($build);
    $this->assertStringContainsString('Pasta bake', $output);
    $this->assertStringContainsString('Watercress soup', $output);
    $this->assertStringNotContainsString('DrupalComponent', $output);
  }

  /**
   * Preview state belongs to one editor. A forged token cannot save a draft.
   */
  public function testAccountAndReview(): void {
    $this->denied(fn() => $this->drafts->review($this->session, 'No preview'));
    $this->preview();
    $review = $this->drafts->review($this->session, 'Dinner');
    $this->denied(fn() => $this->drafts->create($this->session, str_repeat('0', 48)));
    $this->denied(fn() => $this->drafts->review($this->session, '<p>Not a title</p>'));
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $review = $this->drafts->review($this->session, 'Another dinner');
    $this->setCurrentUser($this->createUser(self::PERMISSIONS));
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $this->denied(fn() => $this->drafts->review($this->session, 'Another editor'));
    $this->assertSame(0, $this->countDrafts());
  }

  /**
   * OpenUI and core creation permissions each gate review independently.
   */
  public function testPermissions(): void {
    foreach (['create openui drafts', 'create openui_collection content'] as $permission) {
      $this->setCurrentUser($this->createUser(array_diff(self::PERMISSIONS, [$permission])));
      $this->session = $this->container->get('openui.composer')->open('Dinner', 'stark', '')['ui']['session_id'];
      $this->preview();
      $this->denied(fn() => $this->drafts->review($this->session, 'Dinner'));
    }
    $this->assertSame(0, $this->countDrafts());
  }

  /**
   * Changes to the preview, references or bindings invalidate prior consent.
   */
  public function testStaleAndInaccessibleReferences(): void {
    $this->preview();
    $review = $this->drafts->review($this->session, 'Dinner');
    $this->preview();
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $review = $this->drafts->review($this->session, 'Dinner');
    $this->main->setTitle('A different main')->save();
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $review = $this->drafts->review($this->session, 'Dinner');
    $this->main->setUnpublished()->save();
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $this->main->setPublished()->save();
    $review = $this->drafts->review($this->session, 'Dinner');
    $this->config('openui_content.settings')->set('bindings', [])->save();
    $this->denied(fn() => $this->drafts->create($this->session, $review['token']));
    $this->assertSame(0, $this->countDrafts());
  }

  /**
   * Each read follows reference edits, publication and current display policy.
   */
  public function testSnapshot(): void {
    $this->preview();
    $review = $this->drafts->review($this->session, 'Friday');
    $draft = $this->drafts->create($this->session, $review['token']);
    $id = (string) $draft->id();
    $selection = $this->drafts->snapshot($id);
    $this->assertSame([(string) $this->main->id(), (string) $this->soup->id()], $selection['ids']);
    $this->denied(fn() => $this->drafts->snapshot($id, 'unapproved'));
    $this->denied(fn() => $this->drafts->snapshot((string) $this->main->id()));
    $this->main->setNewRevision();
    $this->main->setTitle('Changed in the kitchen')->save();
    $this->assertSame($selection, $this->drafts->snapshot($id));
    $draft->setNewRevision();
    $draft->set('field_openui_items', array_reverse($selection['ids']))->save();
    $this->assertSame(array_reverse($selection['ids']), $this->drafts->snapshot($id)['ids']);
    $this->soup->setUnpublished()->save();
    $this->denied(fn() => $this->drafts->snapshot($id));
    $this->soup->setPublished()->save();
    $this->setCurrentUser($this->createUser(self::PERMISSIONS));
    $this->denied(fn() => $this->drafts->snapshot($id));
  }

  /**
   * Counts all collections, including those invisible to the test account.
   */
  private function countDrafts(): int {
    return (int) $this->container->get('entity_type.manager')->getStorage('node')
      ->getQuery()->accessCheck(FALSE)->condition('type', 'openui_collection')->count()->execute();
  }

  /**
   * Asserts a rejected request.
   */
  private function denied(callable $action): void {
    try {
      $action();
      $this->fail('A draft operation should have been rejected.');
    }
    catch (\InvalidArgumentException $exception) {
      $this->assertNotEmpty($exception->getMessage());
    }
  }

}
