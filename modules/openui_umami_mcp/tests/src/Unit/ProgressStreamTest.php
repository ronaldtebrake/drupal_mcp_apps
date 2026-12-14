<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_umami_mcp\Unit;

use Drupal\openui_umami_mcp\ProgressStream;
use Drupal\Tests\UnitTestCase;
use PHPUnit\Framework\Attributes\Group;

#[Group('openui')]
final class ProgressStreamTest extends UnitTestCase {

  public function testBoundedUnicodeDeltasAndReplacement(): void {
    $original = str_repeat('Café ☕ ', 500);
    $replacement = 'root = Page([])';
    $messages = [];
    $source = ProgressStream::consume([
      ['type' => 'source', 'source' => $original],
      ['type' => 'done', 'source' => $replacement],
    ], static function (int $sequence, string $message) use (&$messages): void {
      $messages[] = [$sequence, $message];
    });
    $this->assertSame($replacement, $source);
    $reconstructed = '';
    foreach ($messages as $index => [$sequence, $message]) {
      $this->assertSame($index + 1, $sequence);
      $this->assertLessThanOrEqual(16384, strlen($message));
      $event = json_decode($message, TRUE, 512, JSON_THROW_ON_ERROR);
      $this->assertSame('openui-umami', $event['kind']);
      if ($event['reset']) {
        $reconstructed = '';
      }
      $reconstructed .= $event['delta'];
    }
    $this->assertSame($replacement, $reconstructed);
    $this->assertGreaterThan(2, count($messages));
  }

  public function testRejectsOversizedSource(): void {
    $this->expectException(\RuntimeException::class);
    ProgressStream::consume([['type' => 'done', 'source' => str_repeat('x', 65537)]], static fn () => NULL);
  }

  public function testRequiresCompletedGeneration(): void {
    $this->expectException(\RuntimeException::class);
    ProgressStream::consume([['type' => 'source', 'source' => 'root = Page([])']], static fn () => NULL);
  }

}
