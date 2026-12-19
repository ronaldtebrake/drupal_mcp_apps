<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_drafts\Functional;

use Drupal\Core\Config\PreExistingConfigException;
use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Entity\Entity\EntityViewMode;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\node\Entity\Node;
use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Checks the lifecycle of site-owned collection configuration and content.
 */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class CollectionInstallTest extends BrowserTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['openui_content', 'node'];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * Reinstall preserves a custom display and an existing unpublished draft.
   */
  public function testReinstall(): void {
    EntityViewMode::create(['id' => 'node.card', 'targetEntityType' => 'node', 'status' => TRUE, 'label' => 'Card'])->save();
    $this->container->get('module_installer')->install(['openui_drafts']);
    $display = EntityViewDisplay::load('node.openui_collection.default');
    $items = $display->getComponent('field_openui_items');
    $this->assertSame('card', $items['settings']['view_mode']);
    $items['settings']['view_mode'] = 'teaser';
    $items['label'] = 'above';
    $display->setComponent('field_openui_items', $items)->save();
    $this->drupalCreateContentType(['type' => 'recipe']);
    $recipe = $this->drupalCreateNode(['type' => 'recipe']);
    $draft = $this->drupalCreateNode([
      'type' => 'openui_collection',
      'status' => FALSE,
      'field_openui_items' => [$recipe->id()],
    ]);

    $this->container->get('module_installer')->uninstall(['openui_drafts']);
    $this->assertFalse($this->container->get('module_handler')->moduleExists('openui_drafts'));
    $this->assertTrue(drupal_check_module('openui_drafts'));
    $this->container->get('module_installer')->install(['openui_drafts']);
    $this->assertTrue($this->container->has('openui_drafts.collection'));
    $restored = Node::load($draft->id());
    $this->assertFalse($restored->isPublished());
    $this->assertSame($draft->uuid(), $restored->uuid());
    $this->assertSame($recipe->uuid(), $restored->get('field_openui_items')->entity->uuid());
    $restored_display = EntityViewDisplay::load('node.openui_collection.default');
    $this->assertSame($display->uuid(), $restored_display->uuid());
    $this->assertSame($items, $restored_display->getComponent('field_openui_items'));
  }

  /**
   * Do not add a collection field to a pre-existing, unrelated content type.
   */
  public function testForeignBundle(): void {
    $this->drupalCreateContentType(['type' => 'openui_collection', 'name' => 'Unrelated']);
    $this->assertFalse(drupal_check_module('openui_drafts'));
    $this->expectException(PreExistingConfigException::class);
    $this->expectExceptionMessage('node.type.openui_collection');
    $this->container->get('module_installer')->install(['openui_drafts']);
  }

  /**
   * Never reuse unrelated field storage, even if its type is compatible.
   */
  public function testForeignField(): void {
    FieldStorageConfig::create([
      'entity_type' => 'node',
      'field_name' => 'field_openui_items',
      'type' => 'entity_reference',
      'settings' => ['target_type' => 'node'],
    ])->save();
    $this->assertFalse(drupal_check_module('openui_drafts'));
    $this->expectException(PreExistingConfigException::class);
    $this->expectExceptionMessage('field.storage.node.field_openui_items');
    $this->container->get('module_installer')->install(['openui_drafts']);
  }

}
