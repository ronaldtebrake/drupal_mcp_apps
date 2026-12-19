<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_drafts\Functional;

use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Checks the native review form and the transition to normal node editing.
 */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class CollectionFormTest extends BrowserTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['block', 'openui_drafts'];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * A personal preview requires explicit review before any node is saved.
   */
  public function testReviewAndEdit(): void {
    $this->drupalPlaceBlock('system_messages_block');
    $this->drupalCreateContentType(['type' => 'recipe']);
    $recipe = $this->drupalCreateNode(['type' => 'recipe', 'title' => 'Dinner recipe', 'status' => TRUE]);
    $this->config('openui_content.settings')->set('bindings', [
      ['entity_type' => 'node', 'bundle' => 'recipe', 'view_modes' => ['teaser'], 'fields' => []],
    ])->save();
    $account = $this->drupalCreateUser([
      'access content',
      'use mcp apps composer',
      'render openui content',
      'view own unpublished content',
      'edit own openui_collection content',
      'create openui drafts',
      'create openui_collection content',
    ]);
    $switcher = $this->container->get('account_switcher');
    $switcher->switchTo($account);
    try {
      $composer = $this->container->get('openui.composer');
      $session = $composer->open('Dinner', 'stark', '')['ui']['session_id'];
      $composer->preview($session, [
        [
          'component' => 'openui_content:entity',
          'props' => ['entity_type' => 'node', 'entity_id' => (string) $recipe->id(), 'view_mode' => 'teaser'],
        ],
      ]);
    }
    finally {
      $switcher->switchBack();
    }

    $path = '/openui/collection/' . $session;
    $this->drupalGet($path);
    $this->assertSession()->statusCodeEquals(403);
    $this->drupalLogin($account);
    $this->drupalGet($path);
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->buttonNotExists('Create unpublished draft');
    $this->submitForm(['title' => 'Friday menu'], 'Review collection');
    $this->assertSession()->pageTextContains('Dinner recipe');
    $this->assertSession()->pageTextContains('Friday menu');
    $this->assertSession()->buttonExists('Create unpublished draft');
    $this->submitForm([], 'Create unpublished draft');
    $storage = $this->container->get('entity_type.manager')->getStorage('node');
    $this->assertSame(0, (int) $storage->getQuery()->accessCheck(FALSE)->condition('type', 'openui_collection')->count()->execute());
    $this->submitForm(['confirm' => TRUE], 'Create unpublished draft');
    $drafts = $storage->loadByProperties(['type' => 'openui_collection']);
    $this->assertCount(1, $drafts);
    $draft = reset($drafts);
    $this->assertFalse($draft->isPublished());
    $this->assertSession()->addressEquals('/node/' . $draft->id() . '/edit');
    $this->assertSession()->fieldValueEquals('title[0][value]', 'Friday menu');
    $this->assertSession()->fieldValueEquals('field_openui_items[0][target_id]', 'Dinner recipe (' . $recipe->id() . ')');
    $this->assertSession()->fieldNotExists('status[value]');
    $this->submitForm(['title[0][value]' => 'Friday dinner'], 'Save');
    $edited = $storage->loadUnchanged($draft->id());
    $this->assertSame('Friday dinner', $edited->getTitle());
    $this->assertNotSame($draft->getRevisionId(), $edited->getRevisionId());
    $this->assertFalse($edited->isPublished());
  }

}
