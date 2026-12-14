<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_umami\Kernel;

use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Entity\Entity\EntityViewMode;
use Drupal\field\Entity\FieldConfig;
use Drupal\field\Entity\FieldStorageConfig;
use Drupal\KernelTests\KernelTestBase;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\taxonomy\Entity\Term;
use Drupal\taxonomy\Entity\Vocabulary;
use Drupal\Tests\user\Traits\UserCreationTrait;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/** Proves real-node grounding, account boundaries and Drupal AI streaming. */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class UmamiTest extends KernelTestBase {
  use UserCreationTrait;

  protected bool $usesSuperUserAccessPolicy = FALSE;
  protected static $modules = ['system', 'user', 'field', 'text', 'filter', 'node', 'taxonomy', 'block', 'file', 'layout_discovery', 'key', 'ai', 'openui', 'openui_content', 'openui_umami', 'openui_umami_test'];
  private array $ids;

  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installSchema('node', ['node_access']);
    $this->installConfig(['system', 'user', 'node', 'field', 'filter', 'ai', 'openui', 'openui_content']);
    $this->container->get('theme_installer')->install(['stark']);
    $this->config('system.theme')->set('default', 'stark')->save();
    NodeType::create(['type' => 'recipe', 'name' => 'Recipe'])->save();
    NodeType::create(['type' => 'article', 'name' => 'Article'])->save();
    foreach (['field_summary' => 'string', 'field_preparation_time' => 'integer', 'field_cooking_time' => 'integer', 'field_number_of_servings' => 'integer', 'field_ingredients' => 'string'] as $name => $type) {
      FieldStorageConfig::create(['field_name' => $name, 'entity_type' => 'node', 'type' => $type, 'cardinality' => $name === 'field_ingredients' ? -1 : 1])->save();
      FieldConfig::create(['field_name' => $name, 'entity_type' => 'node', 'bundle' => 'recipe', 'label' => $name])->save();
    }
    EntityViewMode::create(['id' => 'node.card', 'targetEntityType' => 'node', 'label' => 'Card'])->save();
    foreach (['card', 'full', 'default'] as $mode) {
      EntityViewDisplay::create(['targetEntityType' => 'node', 'bundle' => 'recipe', 'mode' => $mode, 'status' => TRUE])
        ->setComponent('field_summary', ['type' => 'string', 'label' => 'hidden'])
        ->setComponent('field_preparation_time', ['type' => 'number_integer', 'label' => 'above'])
        ->setComponent('field_cooking_time', ['type' => 'number_integer', 'label' => 'above'])
        ->setComponent('field_number_of_servings', ['type' => 'number_integer', 'label' => 'above'])
        ->setComponent('field_ingredients', ['type' => 'string', 'label' => 'above'])->save();
    }
    $this->container->get('module_handler')->loadInclude('openui_umami', 'install');
    openui_umami_install();
    $this->setCurrentUser($this->createUser(['access content', 'generate openui umami', 'use mcp apps composer', 'render openui content']));
    $this->ids = [];
    foreach ([['Pasta from Drupal', 10, 15, 1, 'recipe'], ['Soup from Drupal', 5, 20, 1, 'recipe'], ['Private draft recipe', 2, 1, 0, 'recipe'], ['Unrelated article', 0, 0, 1, 'article']] as [$title, $prep, $cook, $status, $type]) {
      $node = Node::create(['type' => $type, 'title' => $title, 'status' => $status, 'uid' => $this->container->get('current_user')->id()] + ($type === 'recipe' ? ['field_summary' => 'Actual stored summary', 'field_preparation_time' => $prep, 'field_cooking_time' => $cook, 'field_number_of_servings' => 4, 'field_ingredients' => ['Tomatoes', 'Water']] : []));
      $node->save();
      $this->ids[] = (string) $node->id();
    }
  }

  public function testPublishedCatalogAndStrictNativeRendering(): void {
    $catalog = $this->container->get('openui_umami.catalog');
    $recipes = $catalog->catalog()['recipes'];
    $this->assertSame(array_slice($this->ids, 0, 2), array_map('strval', array_keys($recipes)));
    $this->assertSame(25, $recipes[$this->ids[0]]['total_minutes']);
    $this->assertSame(4, $recipes[$this->ids[0]]['servings']);
    $this->assertSame(['Tomatoes', 'Water'], $recipes[$this->ids[0]]['ingredients']);
    $this->assertStringContainsString('/node/' . $this->ids[0], $recipes[$this->ids[0]]['url']);
    $renderer = $this->container->get('openui_umami.renderer');
    $boot = $renderer->start();
    $this->assertFalse($boot['generation']['configured']);
    $preview = $renderer->preview($boot['session_id'], [$this->card($this->ids[0])]);
    $this->assertStringContainsString('Pasta from Drupal', $preview['html']);
    $this->assertStringContainsString('Actual stored summary', $preview['html']);
    $this->assertSame([$this->ids[0]], $preview['entity_ids']);
    $this->assertNotEmpty($preview['navigation']);
    $forged = $this->card($this->ids[0]);
    $forged['props']['title'] = 'Invented facts';
    $full = $this->card($this->ids[0]);
    $full['props']['view_mode'] = 'full';
    foreach ([[$forged], [$full], [$this->card($this->ids[2])], [$this->card($this->ids[3])], [['component' => 'openui_content:field', 'props' => ['entity_type' => 'node', 'entity_id' => $this->ids[0], 'view_mode' => 'full', 'field_name' => 'uid'], 'slots' => []]]] as $invalid) {
      $this->denied(fn() => $renderer->preview($boot['session_id'], $invalid));
    }
    Node::load($this->ids[0])->setUnpublished()->save();
    $this->denied(fn() => $renderer->preview($boot['session_id'], [$this->card($this->ids[0])]));
    $this->setCurrentUser($this->createUser(['access content', 'generate openui umami', 'use mcp apps composer', 'render openui content']));
    $this->denied(fn() => $renderer->preview($boot['session_id'], [$this->card($this->ids[1])]));
  }

  public function testActualProviderUsesSelectedContentAndSafeErrors(): void {
    $this->config('ai.settings')->set('default_providers.chat', ['provider_id' => 'openui_umami_fixture', 'model_id' => 'fixture'])->save();
    $this->assertTrue($this->container->get('openui_umami.renderer')->start()['generation']['test_fixture']);
    $generator = $this->container->get('openui_umami.generator');
    $events = iterator_to_array($generator->stream('Quick dinners for four.', ['mode' => 'discovery']), FALSE);
    $this->assertSame('done', end($events)['type']);
    $this->assertStringContainsString('openui_content:entity', end($events)['source']);
    $this->assertSame(end($events)['source'], implode('', array_column(array_filter($events, static fn(array $event): bool => $event['type'] === 'source'), 'delta')));
    $this->assertGreaterThan(1, count(array_filter($events, static fn(array $event): bool => $event['type'] === 'source')));
    $request = $this->container->get('state')->get('openui_umami_test.request');
    $this->assertStringContainsString('Pasta from Drupal', $request['system']);
    $this->assertStringNotContainsString('Private draft recipe', $request['system']);
    $this->assertStringNotContainsString('Unrelated article', $request['system']);
    $this->assertContains('openui_umami', $request['tags']);
    $this->assertSame(4096, $request['configuration']['max_tokens']);
    $events = iterator_to_array($generator->stream('Compare these.', ['mode' => 'comparison', 'entity_ids' => [$this->ids[1], $this->ids[0]]]), FALSE);
    $this->assertSame('done', end($events)['type']);
    $this->assertStringContainsString('openui_content:field', end($events)['source']);
    $this->assertStringContainsString('"entity_id":"' . $this->ids[1] . '"', end($events)['source']);
    foreach (['test:failure', 'test:oversize', 'test:empty'] as $prompt) {
      $events = iterator_to_array($generator->stream($prompt), FALSE);
      $this->assertSame('error', end($events)['type']);
      $this->assertStringNotContainsString('secret-test-credential', json_encode($events));
    }
    $events = iterator_to_array($generator->stream('Try again.'), FALSE);
    $this->assertSame('done', end($events)['type']);
  }

  public function testRequestPermissionsAndCatalogBounds(): void {
    $generator = $this->container->get('openui_umami.generator');
    foreach ([['', []], [str_repeat('x', 4001), []], ['Find', ['mode' => 'save']], ['Find', ['entity_ids' => [$this->ids[2]]]], ['Find', ['entity_ids' => [$this->ids[0], $this->ids[0]]]], ['Find', ['provider' => 'other']]] as [$prompt, $context]) {
      $this->denied(fn() => $generator->validateRequest($prompt, $context));
    }
    $this->setCurrentUser($this->createUser(['access content', 'generate openui umami', 'use mcp apps composer']));
    $this->expectException(AccessDeniedHttpException::class);
    $this->container->get('openui_umami.catalog')->catalog();
  }

  public function testPrewrittenExamplesUseEligibleAccessibleRecipesWithoutAi(): void {
    $renderer = $this->container->get('openui_umami.renderer');
    $this->assertNull($renderer->start()['example'], 'Do not invent main-course classifications when the site has none.');
    $this->installEntitySchema('taxonomy_term');
    Vocabulary::create(['vid' => 'recipe_category', 'name' => 'Recipe category'])->save();
    $main = Term::create(['vid' => 'recipe_category', 'name' => 'Main courses']);
    $main->save();
    $dessert = Term::create(['vid' => 'recipe_category', 'name' => 'Desserts']);
    $dessert->save();
    FieldStorageConfig::create(['field_name' => 'field_recipe_category', 'entity_type' => 'node', 'type' => 'entity_reference', 'settings' => ['target_type' => 'taxonomy_term']])->save();
    FieldConfig::create(['field_name' => 'field_recipe_category', 'entity_type' => 'node', 'bundle' => 'recipe', 'label' => 'Recipe category'])->save();
    $this->container->get('entity_type.manager')->getStorage('node')->resetCache();
    foreach (['Super easy vegetarian pasta bake', 'Thai green curry'] as $index => $title) {
      Node::load($this->ids[$index])->setTitle($title)->set('field_recipe_category', $main->id())->save();
    }
    // Faster desserts, large-serving mains and unpublished content must not be
    // presented as two quick dinners for four, even when their names match.
    foreach ([[$dessert, 4, 1], [$main, 8, 1], [$main, 4, 0]] as [$category, $servings, $published]) {
      Node::create(['type' => 'recipe', 'title' => 'Thai green curry', 'status' => $published, 'field_recipe_category' => $category->id(), 'field_preparation_time' => 1, 'field_cooking_time' => 1, 'field_number_of_servings' => $servings])->save();
    }
    $boot = $renderer->start();
    $this->assertFalse($boot['generation']['configured']);
    $example = $boot['example'];
    $this->assertIsArray($example);
    $this->assertStringContainsString('30 minutes or less', $example['discovery']['prompt']);
    foreach (['discovery', 'comparison'] as $mode) {
      $source = $example[$mode]['source'];
      $this->assertStringStartsWith("root = Page([layout])\nlayout = DrupalComponent(\"openui_content:columns\"", $source);
      preg_match_all('/"entity_id":"([0-9]+)"/', $source, $matches);
      $this->assertSame(array_slice($this->ids, 0, 2), array_values(array_unique($matches[1])));
      $this->assertLessThan(65536, strlen($source));
    }
    $this->assertStringNotContainsString('openui_content:field', $example['discovery']['source']);
    $this->assertStringContainsString('field_ingredients', $example['comparison']['source']);
    $this->assertStringContainsString('firstPreparation, firstCooking', $example['comparison']['patch']);
    $this->assertStringNotContainsString('Ingredients', $example['comparison']['patch']);
    $this->assertStringNotContainsString('Servings', $example['comparison']['patch']);
    $this->assertNull($this->container->get('state')->get('openui_umami_test.request'), 'Opening examples must never invoke an AI provider.');
    $this->assertSame(['entity_id', 'title', 'url'], array_keys($boot['umami_config']['catalog']['recipes'][$this->ids[0]]));
    Node::load($this->ids[1])->setUnpublished()->save();
    $this->assertNull($renderer->start()['example'], 'Hide examples if fewer than two appropriate accessible recipes remain.');
    $this->setCurrentUser($this->createUser(['access content']));
    $this->expectException(AccessDeniedHttpException::class);
    $this->container->get('openui_umami.examples')->build([]);
  }

  private function card(string $id): array {
    return ['component' => 'openui_content:entity', 'props' => ['entity_type' => 'node', 'entity_id' => $id, 'view_mode' => 'card'], 'slots' => []];
  }

  private function denied(callable $operation): void {
    try {
      $operation();
      $this->fail('Invalid recipe input was accepted.');
    }
    catch (\InvalidArgumentException $error) {
      $this->assertNotEmpty($error->getMessage());
    }
  }

}
