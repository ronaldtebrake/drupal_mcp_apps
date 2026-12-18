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
$fixtures = array_column($cases, 'component');
if (count($fixtures) !== 25 || count($fixtures) !== count($catalog) || array_diff(array_keys($catalog), $fixtures)) {
  throw new \RuntimeException('Expected one fixture per installed SDC before the browser policy is applied.');
}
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
      // A list item needs its native parent in a valid document.
      $parent = $id === 'openui_elements:list-item'
        ? $node('openui_elements:list-block', [], ['children' => [$case]]) : $case;
      $tree = $composition->validate([$parent]);
      $html = $preview->render($tree, 'umami')['html'];
      // Native content bindings replace the SDC wrapper with Drupal output.
      [$marker, $value] = match ($id) {
        'openui_content:columns' => ['layout--twocol', 'Garden recipes'],
        'openui_content:entity' => ['openui-recipe--shopping', 'Garlic mushrooms on toast'],
        'openui_content:field' => ['field--name-field-summary', 'Golden mushrooms'],
        default => ['data-component-id="' . $id . '"', 'Garden recipes'],
      };
      $end = strpos($html, '</main>');
      $body = substr($html, 0, $end ?: 0);
      if (!str_contains($body, $marker) || !str_contains($body, $value)) {
        throw new \UnexpectedValueException();
      }
      echo "PASS $id\n";
    }
    catch (\Throwable $e) {
      // Never print the preview, settings, asset data or exception contents.
      $failed[] = $id;
      echo "FAIL $id (" . get_class($e) . ")\n";
    }
  }
}
finally {
  $switcher->switchBack();
}
if ($failed) {
  throw new \RuntimeException('Failed component checks: ' . implode(', ', $failed));
}
echo count($cases) . " validated and rendered component fixtures.\n";
