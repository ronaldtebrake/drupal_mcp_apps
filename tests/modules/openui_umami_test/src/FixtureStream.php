<?php

declare(strict_types=1);

namespace Drupal\openui_umami_test;

use Drupal\ai\OperationType\Chat\StreamedChatMessageIterator;

/** Deterministic provider chunks exercising Drupal AI's real stream wrapper. */
final class FixtureStream extends StreamedChatMessageIterator {

  public function doIterate(): \Generator {
    $delay = min(100000, max(0, (int) \Drupal::state()->get('openui_umami_test.delay_us', 0)));
    foreach ($this->iterator as $delta) {
      if ($delay) {
        usleep($delay);
      }
      yield $this->createStreamedChatMessage('assistant', $delta, []);
    }
  }

}
