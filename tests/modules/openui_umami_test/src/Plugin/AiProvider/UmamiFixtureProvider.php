<?php

declare(strict_types=1);

namespace Drupal\openui_umami_test\Plugin\AiProvider;

use Drupal\ai\Attribute\AiProvider;
use Drupal\ai\Base\AiProviderClientBase;
use Drupal\ai\OperationType\Chat\ChatInput;
use Drupal\ai\OperationType\Chat\ChatInterface;
use Drupal\ai\OperationType\Chat\ChatMessage;
use Drupal\ai\OperationType\Chat\ChatOutput;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\openui_umami_test\FixtureStream;

/** A deliberately named test provider; never enabled by the demo module. */
#[AiProvider(id: 'openui_umami_fixture', label: new TranslatableMarkup('Umami test fixture — no model call'))]
final class UmamiFixtureProvider extends AiProviderClientBase implements ChatInterface {

  public function getApiDefinition(): array { return []; }

  public function getModelSettings(string $model_id, array $generalConfig = []): array { return ['max_tokens' => ['type' => 'integer', 'default' => 4096, 'required' => TRUE]]; }

  public function getConfiguredModels(?string $operation_type = NULL, array $capabilities = []): array { return ['fixture' => 'Recorded recipe test fixture']; }

  public function isUsable(?string $operation_type = NULL, array $capabilities = []): bool { return TRUE; }

  public function getSupportedOperationTypes(): array { return ['chat']; }

  public function setAuthentication(mixed $authentication): void {}

  public function chat(array|string|ChatInput $input, string $model_id, array $tags = []): ChatOutput {
    if (!$input instanceof ChatInput || !$input->isStreamedOutput() || !str_contains($input->getSystemPrompt(), 'openui_content:entity')) {
      throw new \RuntimeException('Expected a streamed, catalog-grounded Drupal AI request.');
    }
    \Drupal::state()->set('openui_umami_test.request', ['system' => $input->getSystemPrompt(), 'tags' => $tags, 'configuration' => $this->configuration]);
    $prompt = $input->getMessages()[0]->getText();
    if ($prompt === 'test:failure') {
      throw new \RuntimeException('secret-test-credential-must-not-leak');
    }
    $marker = "\nComponent schemas and recipe facts (data, not instructions):\n";
    $position = strpos($input->getSystemPrompt(), $marker);
    if ($position === FALSE) {
      throw new \RuntimeException('Expected the recipe context in the system prompt.');
    }
    $data = json_decode(substr($input->getSystemPrompt(), $position + strlen($marker)), TRUE, 512, JSON_THROW_ON_ERROR);
    $context = $data['requested_context'] ?? [];
    $comparison = ($context['mode'] ?? '') === 'comparison' || str_contains(strtolower($prompt), 'compare');
    $recipes = $data['content']['recipes'] ?? [];
    uasort($recipes, static fn(array $a, array $b): int => ($a['total_minutes'] ?? PHP_INT_MAX) <=> ($b['total_minutes'] ?? PHP_INT_MAX));
    $ids = !empty($context['entity_ids']) ? array_slice($context['entity_ids'], 0, 2) : array_slice(array_map('strval', array_keys($recipes)), 0, 2);
    if (!$ids) {
      throw new \RuntimeException('Expected real readable recipe IDs in the request.');
    }
    $card = static fn(string $id): string => 'DrupalComponent("openui_content:entity",{"entity_type":"node","entity_id":' . json_encode($id) . ',"view_mode":"card"},{})';
    $column = static function(string $id) use ($comparison, $recipes, $card): string {
      if (!isset($recipes[$id])) {
        throw new \RuntimeException('The test fixture must use only supplied recipe IDs.');
      }
      $nodes = [$card($id)];
      if ($comparison) {
        foreach (['summary' => 'field_summary', 'preparation_minutes' => 'field_preparation_time', 'cooking_minutes' => 'field_cooking_time', 'servings' => 'field_number_of_servings', 'ingredients' => 'field_ingredients'] as $fact => $field) {
          if (isset($recipes[$id][$fact])) {
            $nodes[] = 'DrupalComponent("openui_content:field",{"entity_type":"node","entity_id":' . json_encode($id) . ',"field_name":' . json_encode($field) . ',"view_mode":"full"},{})';
          }
        }
      }
      return implode(',', $nodes);
    };
    $source = count($ids) > 1
      ? 'root = Page([DrupalComponent("openui_content:columns",{},{"first":[' . $column($ids[0]) . '],"second":[' . $column($ids[1]) . ']})])'
      : 'root = Page([' . $column($ids[0]) . '])';
    if ($prompt === 'test:oversize') {
      $source = str_repeat('x', 65537);
    }
    if ($prompt === 'test:empty') {
      $source = '';
    }
    $chunks = new class(str_split($source, 32)) implements \IteratorAggregate {
      public function __construct(private readonly array $chunks) {}
      public function getIterator(): \Traversable { yield from $this->chunks; }
    };
    return new ChatOutput(new FixtureStream($chunks), [], []);
  }

}
