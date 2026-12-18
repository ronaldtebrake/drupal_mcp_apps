<?php

declare(strict_types=1);

// Run with drush php:script on the disposable --studio site before images.php.
// No composer session, policy overrides or content edits. Inspect only the HTML
// returned by OpenUI after validation, Drupal/Twig rendering and asset handling.
$node = static fn(string $component, array $props = [], array $slots = []) => compact('component', 'props', 'slots');
$text = [$node('umami:title', ['html_tag' => 'span', 'label' => 'Garden recipes'])];
$image = $node('canvas:image', [
  'src' => '/core/misc/druplicon.png',
  'alt' => 'Garden recipes',
  'width' => 88,
  'height' => 100,
  'loading' => 'eager',
]);
$item = $node('openui_elements:list-item', ['title' => 'Garden recipes']);
$tab = $node('openui_elements:tab-item', ['trigger' => 'Recipes', 'value' => 'recipes'], ['children' => $text]);
$input = $node('openui_elements:input', ['name' => 'servings', 'type' => 'number', 'value' => '2']);
$control = $node('openui_elements:form-control', [
  'label' => 'Servings',
  'hint' => 'How many diners?',
], ['input' => [$input]]);
$recipe = ['entity_type' => 'node', 'entity_id' => '20'];
$cases = [
  $node('openui_content:columns', [], ['first' => $text, 'second' => $text]),
  $node('openui_content:entity', $recipe + ['view_mode' => 'openui_shopping']),
  $node('openui_content:field', $recipe + ['view_mode' => 'full', 'field_name' => 'field_summary']),
  $node('openui_elements:button', ['label' => 'Garden recipes', 'variant' => 'primary']),
  $node('openui_elements:card', ['direction' => 'column'], ['children' => $text]),
  $node('openui_elements:card-header', ['title' => 'Garden recipes']),
  $node('openui_elements:list-block', ['variant' => 'number'], ['children' => [$item]]),
  $item,
  $node('openui_elements:stack', ['gap' => 's'], ['children' => $text]),
  $node('openui_elements:stat', ['label' => 'Garden recipes', 'value' => '11']),
  $node('openui_elements:text-content', ['text' => 'Garden recipes']),
  $node('openui_elements:form', ['name' => 'Garden recipes'], [
    'fields' => [$control],
    'buttons' => [$node('openui_elements:button', ['label' => 'Apply'])],
  ]),
  $control,
  $input,
  $node('openui_elements:select', [
    'name' => 'menu',
    'placeholder' => 'Choose a menu',
    'items' => [['label' => 'Winter recipes', 'value' => 'winter'], ['label' => 'Garden recipes', 'value' => 'garden']],
    'value' => 'garden',
  ]),
  $node('openui_elements:tabs', [], ['children' => [
    $tab,
    $node('openui_elements:tab-item', ['trigger' => 'Shopping', 'value' => 'shopping'], [
      'children' => [$node('openui_elements:text-content', ['text' => 'Buy fresh herbs'])],
    ]),
  ]]),
  $tab,
  $node('openui_elements:table', ['columns' => [
    ['label' => 'Menu', 'data' => ['Garden recipes', 'Winter recipes']],
    ['label' => 'Servings', 'type' => 'number', 'data' => [2, 4]],
  ]]),
  $node('openui_elements:bar-chart', [
    'labels' => ['Garden recipes', 'Winter recipes'],
    'series' => [['category' => 'Servings', 'values' => [2, 4]]],
    'variant' => 'grouped',
  ]),
  $node('umami:title', ['html_tag' => 'h2', 'label' => 'Garden recipes']),
  $node('umami:badge', ['icon' => 'timer'], ['text' => $text]),
  // Core declares "content" but the banner Twig template uses "banner_content".
  // Only test the image slot, which the schema and the template both expose.
  $node('umami:banner', [], ['image' => [$image]]),
  $node('umami:branding', ['url' => '/'], ['site_name' => $text]),
  $node('umami:card', ['html_tag' => 'article'], ['content' => $text]),
  $node('umami:disclaimer', [], ['disclaimer' => $text]),
  $node('umami:footer-block', [], ['content' => $text]),
  $node('umami:header', [], ['dropdown' => $text]),
  $node('umami:read-more', ['url' => '/recipes'], ['text' => $text]),
  $node('navigation:badge', ['status' => 'success'], ['label' => $text]),
  $node('navigation:message', ['type' => 'status', 'content' => 'Garden recipes']),
  $node('navigation:title', ['html_tag' => 'h3', 'modifiers' => ['xs']], ['content' => $text]),
  $node('navigation:toolbar-button', ['html_tag' => 'button', 'text' => 'Garden recipes']),
  $image,
];
$composition = \Drupal::service('openui.composition');
$preview = \Drupal::service('openui.preview');
$catalog = \Drupal::service('openui.catalog')->list();
// These are the exact trees produced from the 82 standard OpenUI calls.
// Keep the original individual assertions as well, including the extra Stat.
$path = dirname(__DIR__, 3) . '/drupal_openui/tests/fixtures/standard-drupal.json';
$standard = json_decode(file_get_contents($path), TRUE, flags: JSON_THROW_ON_ERROR);
if (count($standard) !== 30 || count($catalog) !== 74) {
  throw new RuntimeException('Unexpected program or installed component count.');
}
$verified = [];
$account = user_load_by_name('umami_demo');
if (!$account || !$account->isActive() || $account->hasPermission('administer permissions')) {
  throw new \RuntimeException('Expected a disposable studio demo reader.');
}
$switcher = \Drupal::service('account_switcher');
$switcher->switchTo($account);
$failed = [];
try {
  foreach ($cases as $case) {
    $id = $case['component'];
    try {
      // Exercise child components in their native parent.
      $parent = match ($id) {
        'openui_elements:list-item' => $node('openui_elements:list-block', [], ['children' => [$case]]),
        'openui_elements:tab-item' => $node('openui_elements:tabs', [], ['children' => [$case]]),
        default => $case,
      };
      $tree = $composition->validate([$parent]);
      $html = $preview->render($tree, 'umami')['html'];
      // Native content bindings replace the SDC wrapper with Drupal output.
      [$marker, $value] = match ($id) {
        'openui_content:columns' => ['layout--twocol', 'Garden recipes'],
        'openui_content:entity' => ['openui-recipe--shopping', 'Garlic mushrooms on toast'],
        'openui_content:field' => ['field--name-field-summary', 'Golden mushrooms'],
        'openui_elements:form-control' => ['data-component-id="' . $id . '"', 'How many diners?'],
        'openui_elements:input' => ['data-component-id="' . $id . '"', 'data-openui-input="servings"'],
        default => ['data-component-id="' . $id . '"', 'Garden recipes'],
      };
      $end = strpos($html, '</main>');
      $body = substr($html, 0, $end ?: 0);
      if (!str_contains($body, $marker) || !str_contains($body, $value)) {
        throw new \UnexpectedValueException();
      }
      // Verify the live controls and data, including the accessible chart table.
      $expect = match ($id) {
        'openui_elements:form' => 'not(//form) and //fieldset[@data-openui-form="Garden recipes"][.//input[@disabled]]//button[@disabled and @type="button" and normalize-space()="Apply"]',
        'openui_elements:form-control' => '//label[@for=//input/@id and normalize-space()="Servings"] and //*[@id=//input/@aria-describedby and normalize-space()="How many diners?"]',
        'openui_elements:input' => '//input[@type="number" and @value="2" and @disabled and @autocomplete="off"]',
        'openui_elements:select' => '//select[@data-openui-input="menu" and @disabled and @autocomplete="off"]/option[@selected and @value="garden" and normalize-space()="Garden recipes"]',
        'openui_elements:tabs' => 'count(//*[@data-tabs-label]/section)=2 and //section[@data-tab-value="shopping"][contains(., "Buy fresh herbs")]',
        'openui_elements:tab-item' => '//section[@data-tab-value="recipes"][h3="Recipes" and contains(., "Garden recipes")]',
        'openui_elements:table' => '//th[@scope="col" and normalize-space()="Servings"] and //tbody/tr[2]/td[2][@data-type="number" and normalize-space()="4"]',
        'openui_elements:bar-chart' => 'count(//figure//*[local-name()="rect"])=2 and //figure/details//tbody/tr[1]/td[2][normalize-space()="2"]',
        default => NULL,
      };
      if ($expect !== NULL && !(new DOMXPath(\Drupal\Component\Utility\Html::load($html)))->evaluate("boolean($expect)")) {
        throw new \UnexpectedValueException();
      }
      $verified[$id] = TRUE;
      echo "PASS $id\n";
    }
    catch (\Throwable $e) {
      // Never print the preview, settings, asset data or exception contents.
      $failed[] = $id;
      echo "FAIL $id (" . get_class($e) . ")\n";
    }
  }
  foreach ($standard as $name => $tree) {
    $html = $preview->render($composition->validate($tree), 'umami')['html'];
    $xpath = new DOMXPath(\Drupal\Component\Utility\Html::load($html));
    $counts = [];
    foreach ($xpath->query('//*[@data-component-id]') as $element) {
      $id = $element->getAttribute('data-component-id');
      $counts[$id] = ($counts[$id] ?? 0) + 1;
    }
    $queue = $tree;
    while ($queue) {
      $node = array_pop($queue);
      $id = $node['component'];
      if (empty($counts[$id])) {
        throw new RuntimeException("Expected $id in $name.");
      }
      $counts[$id]--;
      $verified[$id] = TRUE;
      foreach ($node['slots'] as $children) {
        array_push($queue, ...$children);
      }
    }
    echo "PASS OpenUI $name\n";
  }
}
finally {
  $switcher->switchBack();
}
$failed = array_unique([...$failed, ...array_diff(array_keys($catalog), array_keys($verified))]);
if ($failed) {
  throw new \RuntimeException('Failed component checks: ' . implode(', ', $failed));
}
echo count($verified) . " validated and rendered component fixtures.\n";
