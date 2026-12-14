<?php

declare(strict_types=1);

namespace Drupal\openui_umami;

/** Provides text deltas while keeping provider credentials inside Drupal AI. */
interface UmamiModelInterface {

  /** Returns non-secret information about the configured generation source. */
  public function status(): array;

  /** @return iterable<string> Text deltas, or one complete non-streamed answer. */
  public function stream(string $system, string $prompt): iterable;

}
