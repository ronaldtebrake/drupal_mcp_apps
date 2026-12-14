<?php

declare(strict_types=1);

/** Preserve Drupal's session defaults while isolating disposable installations. */
function umamiSessionOptions(array $defaults, string $target, array $overrides = []): array {
  if (!$defaults) {
    throw new RuntimeException('Drupal session defaults are unavailable.');
  }
  $options = array_replace($defaults, $overrides);
  if (isset($options['cookie_domain'])) {
    // Drupal uses cookie_domain instead of name_suffix when it is configured.
    throw new RuntimeException('A shared cookie domain prevents local session isolation.');
  }
  $options['name_suffix'] = 'openui_umami_' . substr(hash('sha256', $target), 0, 24);
  return $options;
}
