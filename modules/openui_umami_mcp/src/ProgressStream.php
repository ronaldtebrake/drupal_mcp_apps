<?php

declare(strict_types=1);

namespace Drupal\openui_umami_mcp;

/**
 * Encodes bounded source deltas for MCP progress; never runs generated code.
 */
final class ProgressStream {

  public const KIND = 'openui-umami';

  /**
   * Forwards real provider events and returns the completed source.
   *
   * @param iterable<array> $events
   *   Events from the shared Drupal AI generator.
   * @param callable(int, string): void $send
   *   Emits a progress sequence and its JSON message.
   */
  public static function consume(iterable $events, callable $send): string {
    $source = '';
    $sent = '';
    $sequence = 0;
    $last_send = microtime(TRUE);
    $flush = static function () use (&$source, &$sent, &$sequence, &$last_send, $send): void {
      if ($source === $sent) {
        return;
      }
      $reset = !str_starts_with($source, $sent);
      $remaining = $reset ? $source : substr($source, strlen($sent));
      // Even strings made entirely of escaped control characters fit in a
      // bounded notification. Splits preserve complete UTF-8 characters.
      do {
        $delta = mb_strcut($remaining, 0, 2048, 'UTF-8');
        $remaining = substr($remaining, strlen($delta));
        $message = json_encode(['kind' => self::KIND, 'version' => 1, 'type' => 'source', 'delta' => $delta, 'reset' => $reset], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (strlen($message) > 16384) {
          throw new \RuntimeException('Umami progress exceeded its message limit.');
        }
        $send(++$sequence, $message);
        $reset = FALSE;
      } while ($remaining !== '');
      $sent = $source;
      $last_send = microtime(TRUE);
    };
    foreach ($events as $event) {
      if (!is_array($event) || !in_array($event['type'] ?? NULL, ['source', 'done', 'error'], TRUE)) {
        continue;
      }
      if ($event['type'] === 'error') {
        throw new \RuntimeException('Umami generation did not complete.');
      }
      if (!is_string($event['source'] ?? NULL) || strlen($event['source']) > 65536 || !mb_check_encoding($event['source'], 'UTF-8')) {
        throw new \RuntimeException('Umami source is invalid or too large.');
      }
      $source = $event['source'];
      if ($event['type'] === 'done') {
        if (trim($source) === '') {
          throw new \RuntimeException('Umami generation returned no source.');
        }
        $flush();
        return $source;
      }
      if (abs(strlen($source) - strlen($sent)) >= 128 || microtime(TRUE) - $last_send >= 0.05) {
        $flush();
      }
    }
    throw new \RuntimeException('Umami generation ended before completion.');
  }

}
