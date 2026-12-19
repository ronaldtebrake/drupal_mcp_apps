<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_drafts_canvas\Functional;

use Drupal\canvas\Entity\Page;
use Drupal\canvas\Plugin\Field\FieldType\ComponentTreeItem;
use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Checks the handoff from a Drupal collection to a real Canvas page.
 */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class CollectionPagesTest extends BrowserTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['openui_drafts_canvas'];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * Only the owner can hand off a saved draft, and Canvas remains editable.
   */
  public function testEditableHandoff(): void {
    $this->drupalPlaceBlock('system_messages_block');
    $this->drupalPlaceBlock('local_tasks_block');
    $this->drupalCreateContentType(['type' => 'recipe']);
    $this->config('openui_content.settings')->set('bindings', [
      ['entity_type' => 'node', 'bundle' => 'recipe', 'view_modes' => ['teaser'], 'fields' => []],
    ])->save();
    $permissions = [
      'access content',
      'use mcp apps composer',
      'render openui content',
      'view own unpublished content',
      'edit own openui_collection content',
      'create openui drafts',
      'create openui_collection content',
      'create canvas_page',
      'edit canvas_page',
    ];
    $owner = $this->drupalCreateUser($permissions);
    $first = $this->drupalCreateNode(['type' => 'recipe', 'title' => 'Pasta bake']);
    $second = $this->drupalCreateNode(['type' => 'recipe', 'title' => 'Watercress soup']);
    $draft = $this->drupalCreateNode([
      'type' => 'openui_collection',
      'uid' => $owner->id(),
      'title' => 'Friday dinner',
      'status' => FALSE,
      'field_openui_items' => [$first->id(), $second->id()],
    ]);
    $path = '/node/' . $draft->id() . '/openui-canvas';
    $storage = $this->container->get('entity_type.manager')->getStorage('canvas_page');
    $this->drupalGet($path);
    $this->assertSession()->statusCodeEquals(403);
    $this->drupalLogin($this->drupalCreateUser($permissions));
    $this->drupalGet($path);
    $this->assertSession()->statusCodeEquals(403);
    $this->drupalLogin($owner);
    $this->drupalGet($draft->toUrl('edit-form'));
    $this->assertSession()->linkExists('Create Canvas page from saved collection');
    $this->clickLink('Create Canvas page');
    $this->assertSession()->addressEquals($path);
    $this->assertSession()->pageTextContains('Friday dinner');
    $this->assertSession()->pageTextContains('Watercress soup');
    $this->assertEquals(0, $storage->getQuery()->accessCheck(FALSE)->count()->execute());

    // A changed selection needs a new review. A GET never creates a page.
    $draft->setTitle('Saturday dinner')->setNewRevision();
    $draft->save();
    $this->submitForm([], 'Create draft and open Canvas');
    $this->assertEquals(0, $storage->getQuery()->accessCheck(FALSE)->count()->execute());
    $this->drupalGet($path);
    $this->submitForm([], 'Create draft and open Canvas');
    $all = $storage->loadMultiple();
    $this->assertCount(1, $all);
    $page = reset($all);
    $this->assertInstanceOf(Page::class, $page);
    $this->assertSession()->addressEquals($page->toUrl('edit-form'));
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSame('Saturday dinner', $page->label());
    $this->assertFalse($page->isPublished());
    $this->assertEquals($owner->id(), $page->getOwnerId());
    $this->assertCount(2, $page->getComponentTree());
    foreach ($page->getComponentTree() as $component) {
      $this->assertInstanceOf(ComponentTreeItem::class, $component);
      $this->assertSame('block.openui_canvas_card', $component->getComponentId());
      $this->assertSame('teaser', $component->getInputs()['view_mode']);
    }

    $pages = $this->container->get('openui_drafts_canvas.pages');
    $this->assertSame($pages, $this->container->get('openui_canvas.pages'));
    $switcher = $this->container->get('account_switcher');
    $switcher->switchTo($owner);
    try {
      $items = $pages->items($page);
      $this->assertSame([(string) $first->id(), (string) $second->id()], array_column($items, 'id'));
      $uuids = array_column($items, 'uuid');
      $revision = (int) $page->getRevisionId();
      $edited = $pages->reorder($page, array_reverse($uuids), $revision);
      $this->assertFalse($edited->isPublished());
      $this->assertGreaterThan($revision, (int) $edited->getRevisionId());
      $reloaded = $storage->loadUnchanged($page->id());
      $this->assertInstanceOf(Page::class, $reloaded);
      $this->assertSame(array_reverse($items), $pages->items($reloaded));
      $this->assertSame((int) $first->id(), (int) $draft->get('field_openui_items')->first()->get('target_id')->getValue());
      foreach ([
        [$uuids, $revision],
        [[$uuids[0], $uuids[0]], (int) $edited->getRevisionId()],
        [[$uuids[0], 'foreign'], (int) $edited->getRevisionId()],
      ] as [$order, $expected]) {
        try {
          $pages->reorder($edited, $order, $expected);
          $this->fail('Invalid or stale component order was accepted.');
        }
        catch (\InvalidArgumentException $exception) {
          $unchanged = $storage->loadUnchanged($page->id());
          $this->assertInstanceOf(Page::class, $unchanged);
          $this->assertSame($edited->getRevisionId(), $unchanged->getRevisionId());
        }
      }
    }
    finally {
      $switcher->switchBack();
    }

    // Render through the actual Canvas page and check cache invalidation.
    $this->drupalGet($page->toUrl());
    $this->assertSession()->pageTextContains('Watercress soup');
    $second->setTitle('Spring soup')->save();
    $this->drupalGet($page->toUrl());
    $this->assertSession()->pageTextContains('Spring soup');
    $this->assertSession()->pageTextNotContains('Watercress soup');
    $second->setUnpublished()->save();
    $this->drupalGet($page->toUrl());
    $this->assertSession()->pageTextNotContains('Spring soup');
    $this->assertSession()->pageTextContains('Pasta bake');
    $this->drupalGet($path);
    $this->assertSession()->buttonNotExists('Create draft and open Canvas');
    $this->drupalLogout();
    $this->drupalGet($page->toUrl());
    $this->assertSession()->statusCodeEquals(403);

    // Publication is a separate editorial decision. Readers of a published
    // page need ordinary content access, regardless of preview permissions.
    $reader = $this->drupalCreateUser(['access content']);
    $published = $storage->loadUnchanged($page->id());
    $this->assertInstanceOf(Page::class, $published);
    $published->setPublished()->save();
    $this->drupalLogin($reader);
    $this->drupalGet($published->toUrl());
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->pageTextContains('Pasta bake');
    $this->assertSession()->pageTextNotContains('Spring soup');
    $second->setPublished()->save();
    $this->drupalGet($published->toUrl());
    $this->assertSession()->pageTextContains('Spring soup');
    $this->config('openui_content.settings')->set('bindings', [])->save();
    $this->drupalGet($published->toUrl());
    $this->assertSession()->pageTextNotContains('Pasta bake');
    $this->assertSession()->pageTextNotContains('Spring soup');
  }

}
