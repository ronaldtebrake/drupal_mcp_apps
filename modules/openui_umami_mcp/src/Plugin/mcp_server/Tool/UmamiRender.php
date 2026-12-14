<?php

declare(strict_types=1);

namespace Drupal\openui_umami_mcp\Plugin\mcp_server\Tool;

use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\mcp_server\Attribute\Tool;
use Mcp\Schema\Result\CallToolResult;
use Mcp\Server\ClientGateway;

/**
 * Maps the app's renderer transport to the shared validated umami service.
 */
#[Tool(
  id: 'openui_umami_render',
  label: new TranslatableMarkup('Render Umami recipe content'),
  description: new TranslatableMarkup('Render accessible, published recipe entities and approved fields through their existing Drupal view displays. Does not create or save content.'),
  inputSchema: ['type' => 'object', 'properties' => ['operation' => ['type' => 'string', 'enum' => ['start', 'preview', 'asset']], 'arguments' => ['type' => 'object']], 'required' => ['operation', 'arguments'], 'additionalProperties' => FALSE],
  readOnly: TRUE, destructive: FALSE, idempotent: FALSE, openWorld: FALSE,
  meta: ['ui' => ['resourceUri' => UmamiToolBase::URI, 'visibility' => ['app']]],
)]
final class UmamiRender extends UmamiToolBase {

  public function execute(array $arguments, ClientGateway $gateway): CallToolResult {
    if ($denied = $this->denied()) {
      return $denied;
    }
    try {
      if (array_diff(array_keys($arguments), ['operation', 'arguments']) || !is_array($arguments['arguments'] ?? NULL)) {
        throw new \InvalidArgumentException();
      }
      $args = $arguments['arguments'];
      $keys = match ($arguments['operation'] ?? NULL) {
        'start' => ['theme'],
        'preview' => ['session_id', 'composition'],
        'asset' => ['session_id', 'asset_id', 'offset'],
        default => throw new \InvalidArgumentException(),
      };
      if (array_diff(array_keys($args), $keys) || strlen(json_encode($args, JSON_THROW_ON_ERROR)) > 80000) {
        throw new \InvalidArgumentException();
      }
      $valid = match ($arguments['operation']) {
        'start' => !array_key_exists('theme', $args) || is_string($args['theme']),
        'preview' => is_string($args['session_id'] ?? NULL) && is_array($args['composition'] ?? NULL),
        'asset' => is_string($args['session_id'] ?? NULL) && is_string($args['asset_id'] ?? NULL) && is_int($args['offset'] ?? NULL) && $args['offset'] >= 0,
      };
      if (!$valid) {
        throw new \InvalidArgumentException('Use valid umami renderer arguments.');
      }
      $ui = match ($arguments['operation']) {
        'start' => $this->renderer->start($args['theme'] ?? ''),
        'preview' => $this->renderer->preview($args['session_id'], $args['composition']),
        'asset' => $this->renderer->asset($args['session_id'], $args['asset_id'], $args['offset']),
      };
      return $this->result($ui, 'Umami preview updated. Nothing has been saved.');
    }
    catch (\InvalidArgumentException $error) {
      return $this->failure($error->getMessage() ?: 'Use valid umami renderer arguments.');
    }
    catch (\Throwable) {
      return $this->failure('The umami preview request was not valid or its session is unavailable.');
    }
  }

}
