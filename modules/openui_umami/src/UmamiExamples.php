<?php

declare(strict_types=1);

namespace Drupal\openui_umami;

/** Prewritten examples grounded in the account's actual recipe snapshot. */
final class UmamiExamples {

  public function __construct(private readonly UmamiAccess $access) {}

  /** Returns recorded source, never a provider response or a simulated model. */
  public function build(array $recipes): ?array {
    $this->access->assertAllowed();
    $eligible = array_values(array_filter($recipes, static function (array $recipe): bool {
      $main = array_filter($recipe['categories'] ?? [], static fn(string $label): bool => (bool) preg_match('/^(main courses?|platos principales)$/iu', $label));
      return $main && ($recipe['servings'] ?? NULL) === 4
        && isset($recipe['preparation_minutes'], $recipe['cooking_minutes'], $recipe['total_minutes'])
        && $recipe['total_minutes'] > 0 && $recipe['total_minutes'] <= 30;
    }));
    if (count($eligible) < 2) {
      return NULL;
    }
    // Keep catalog order for ties, including across translations.
    usort($eligible, static fn(array $a, array $b): int => $a['total_minutes'] <=> $b['total_minutes']);
    [$first, $second] = array_slice($eligible, 0, 2);
    return [
      'discovery' => [
        'prompt' => 'What can I cook for four in 30 minutes or less?',
        'source' => $this->source($first, $second, FALSE),
      ],
      'comparison' => [
        'prompt' => !empty($first['ingredients']) && !empty($second['ingredients'])
          ? 'Which one takes less prep? Show me the ingredients too.'
          : 'Which one takes less prep? Compare the cooking times too.',
        'source' => $this->source($first, $second, TRUE),
        'patch' => $this->layout(['firstPreparation', 'firstCooking', 'firstCard'], ['secondPreparation', 'secondCooking', 'secondCard']),
      ],
    ];
  }

  private function source(array $first, array $second, bool $comparison): string {
    $declarations = [];
    $slots = [];
    foreach (['first' => $first, 'second' => $second] as $prefix => $recipe) {
      $id = (string) $recipe['entity_id'];
      $card = $prefix . 'Card';
      $declarations[$card] = $this->component('entity', ['entity_type' => 'node', 'entity_id' => $id, 'view_mode' => 'card']);
      $slots[$prefix] = [$card];
      $fields = $comparison ? ['Preparation' => 'field_preparation_time', 'Cooking' => 'field_cooking_time', 'Servings' => 'field_number_of_servings'] : [];
      if ($comparison && !empty($recipe['summary'])) {
        $fields['Summary'] = 'field_summary';
      }
      if ($comparison && !empty($recipe['ingredients'])) {
        $fields['Ingredients'] = 'field_ingredients';
      }
      foreach ($fields as $suffix => $field) {
        $name = $prefix . $suffix;
        $slots[$prefix][] = $name;
        $declarations[$name] = $this->component('field', ['entity_type' => 'node', 'entity_id' => $id, 'field_name' => $field, 'view_mode' => 'full']);
      }
    }
    $lines = ['root = Page([layout])', $this->layout($slots['first'], $slots['second'])];
    foreach ($declarations as $name => $value) {
      $lines[] = $name . ' = ' . $value;
    }
    return implode("\n", $lines) . "\n";
  }

  private function layout(array $first, array $second): string {
    return 'layout = DrupalComponent("openui_content:columns", {}, {"first": [' . implode(', ', $first) . '], "second": [' . implode(', ', $second) . ']})';
  }

  private function component(string $kind, array $props): string {
    return 'DrupalComponent("openui_content:' . $kind . '", ' . json_encode($props, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . ', {})';
  }

}
