<?php

declare(strict_types=1);

namespace Drupal\openui_umami_mcp\Plugin\mcp_server\Tool;

use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\mcp_server\Attribute\Tool;
use Mcp\Schema\Result\CallToolResult;
use Mcp\Server\ClientGateway;

/**
 * Opens the shared umami application without generating or saving content.
 */
#[Tool(
  id: 'openui_umami_open',
  label: new TranslatableMarkup('Ask Umami'),
  description: new TranslatableMarkup('Show a native Drupal recipe interface. First call openui_umami_catalog, compose a static OpenUI program using its recipe IDs, then pass program and the original question here. No Drupal AI provider is required. Omit program to open the prewritten example. Nothing is created or saved.'),
  inputSchema: ['type' => 'object', 'properties' => [
    'theme' => ['type' => 'string', 'maxLength' => 80],
    'program' => ['type' => 'string', 'minLength' => 1, 'maxLength' => 65536, 'description' => 'Complete static OpenUI source using only catalog recipe IDs and allowed native components; maximum 65536 UTF-8 bytes.'],
    'question' => ['type' => 'string', 'maxLength' => 4000, 'description' => 'The original recipe request, displayed as text; maximum 4000 UTF-8 bytes.'],
  ], 'additionalProperties' => FALSE],
  readOnly: TRUE, destructive: FALSE, idempotent: FALSE, openWorld: FALSE,
  meta: ['ui' => ['resourceUri' => UmamiToolBase::URI]],
)]
final class UmamiOpen extends UmamiToolBase {

  public function execute(array $arguments, ClientGateway $gateway): CallToolResult {
    if ($denied = $this->denied()) {
      return $denied;
    }
    if (array_diff(array_keys($arguments), ['theme', 'program', 'question'])) {
      return $this->failure('Use only an optional theme, OpenUI program and question.');
    }
    foreach (['theme' => 80, 'program' => 65536, 'question' => 4000] as $name => $limit) {
      if (array_key_exists($name, $arguments) && (!is_string($arguments[$name]) || strlen($arguments[$name]) > $limit || !mb_check_encoding($arguments[$name], 'UTF-8'))) {
        return $this->failure('Use UTF-8 strings within the theme, program and question limits.');
      }
    }
    if (isset($arguments['program']) && trim($arguments['program']) === '') {
      return $this->failure('Provide a non-empty OpenUI program or omit it to open the example.');
    }
    try {
      $ui = $this->renderer->start($arguments['theme'] ?? '');
      // This remains untrusted source. The app must parse it through the public
      // renderer; never promote it into the trusted bootstrap program/tree.
      if (array_key_exists('program', $arguments)) {
        $ui['agent_program'] = $arguments['program'];
      }
      if (array_key_exists('question', $arguments)) {
        $ui['question'] = $arguments['question'];
      }
      $message = array_key_exists('program', $arguments)
        ? 'Ask Umami is ready. The app validates the supplied OpenUI source and renders the selected native recipes. Nothing has been saved.'
        : 'Ask Umami is ready. The app can show a prewritten example using existing recipes. Nothing has been saved.';
      return $this->result($ui, $message);
    }
    catch (\Throwable) {
      return $this->failure('Ask Umami could not open. Check its Drupal configuration.');
    }
  }

}
