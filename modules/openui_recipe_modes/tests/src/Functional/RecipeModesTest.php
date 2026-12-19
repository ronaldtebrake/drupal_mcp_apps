<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_recipe_modes\Functional;

use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\node\Entity\Node;
use Drupal\openui_recipe_modes\RecipeModes;
use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Exercises the installed Umami display configuration and preview boundary.
 */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class RecipeModesTest extends BrowserTestBase {

  /**
   * {@inheritdoc}
   */
  protected $profile = 'demo_umami';

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['openui_recipe_modes'];

  /**
   * The same node follows its current Drupal displays and field formatters.
   */
  public function testRecipeDisplays(): void {
    $this->assertEmpty($this->config('openui_content.settings')->get('bindings'));
    $this->drupalLogin($this->drupalCreateUser(['administer node display', 'access administration pages']));
    $this->drupalGet('admin/structure/types/manage/recipe/display/openui_kitchen');
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->fieldValueEquals('fields[field_ingredients][type]', 'openui_checklist');
    $this->drupalLogout();

    $existing = [
      'entity_type' => 'node',
      'bundle' => 'recipe',
      'view_modes' => ['card'],
      'fields' => ['field_difficulty'],
    ];
    $this->config('openui_content.settings')->set('bindings', [$existing])->save();
    $script = $this->container->get('extension.list.module')->getPath('openui_recipe_modes') . '/examples/enable.php';
    require $script;
    require $script;
    $policy = $this->config('openui_content.settings')->get('bindings');
    $this->assertCount(2, $policy);
    $this->assertSame($existing, $policy[0]);
    $this->assertSame(RecipeModes::MODES, $policy[1]['view_modes']);
    $this->assertSame([], $policy[1]['fields']);

    $node = Node::create([
      'type' => 'recipe',
      'title' => 'Potato soup',
      'status' => TRUE,
      'moderation_state' => 'published',
      'field_preparation_time' => 12,
      'field_cooking_time' => 18,
      'field_number_of_servings' => 2,
      'field_summary' => 'A winter favourite.',
      'field_ingredients' => ['2 potatoes', '<b>Thyme</b>'],
      'field_recipe_instruction' => 'Chop and simmer.',
    ]);
    $node->save();
    $account = $this->drupalCreateUser(['access content', 'use mcp apps composer', 'render openui content']);
    $switcher = $this->container->get('account_switcher');
    $switcher->switchTo($account);
    try {
      $preview = $this->container->get('openui.preview');
      $render = static fn(string $mode): string => $preview->render([
        [
          'component' => 'openui_content:entity',
          'props' => ['entity_type' => 'node', 'entity_id' => (string) $node->id(), 'view_mode' => $mode],
          'slots' => [],
        ],
      ], 'umami')['html'];
      $guest = $render('openui_guest');
      $this->assertStringContainsString('Potato soup', $guest);
      $this->assertStringContainsString('A winter favourite.', $guest);
      $this->assertStringContainsString('12 minutes', $guest);
      $this->assertStringNotContainsString('2 potatoes', $guest);

      $kitchen = $render('openui_kitchen');
      $this->assertStringContainsString('Chop and simmer.', $kitchen);
      $this->assertStringContainsString('type="checkbox"', $kitchen);
      $this->assertStringNotContainsString('A winter favourite.', $kitchen);
      $shopping = $render('openui_shopping');
      $this->assertStringNotContainsString('Chop and simmer.', $shopping);
      $this->assertSame(2, substr_count($shopping, 'type="checkbox"'));
      $this->assertStringContainsString('&lt;b&gt;Thyme&lt;/b&gt;', $shopping);
      $print = $render('openui_print');
      $this->assertStringContainsString('Chop and simmer.', $print);
      $this->assertStringContainsString('2 potatoes', $print);
      $this->assertStringNotContainsString('type="checkbox"', $print);

      $node->setNewRevision();
      $node->set('field_preparation_time', 15)->save();
      $this->assertStringContainsString('15 minutes', $render('openui_guest'));
      $this->assertStringContainsString('15 minutes', $render('openui_kitchen'));

      $display = EntityViewDisplay::load('node.recipe.openui_guest');
      $display->removeComponent('field_summary')->save();
      $this->assertStringNotContainsString('A winter favourite.', $render('openui_guest'));
      $display->disable()->save();
      try {
        $render('openui_guest');
        $this->fail('A disabled display must never fall back to the default view.');
      }
      catch (\InvalidArgumentException $exception) {
        $this->assertStringContainsString('recipe display', $exception->getMessage());
      }
    }
    finally {
      $switcher->switchBack();
    }
    $this->container->get('module_installer')->uninstall(['openui_recipe_modes']);
    $this->assertSame([$existing], $this->config('openui_content.settings')->get('bindings'));
  }

}
