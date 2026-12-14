<?php

declare(strict_types=1);

namespace Drupal\openui_umami;

use Drupal\ai\AiProviderPluginManager;
use Drupal\ai\OperationType\Chat\ChatInput;
use Drupal\ai\OperationType\Chat\ChatMessage;
use Drupal\ai\OperationType\Chat\StreamedChatMessageIteratorInterface;

/** Calls the site's existing default chat provider through Drupal AI. */
final class DrupalAiModel implements UmamiModelInterface {

  public function __construct(private readonly ?AiProviderPluginManager $providers = NULL) {}

  public function status(): array {
    if (!$this->providers) {
      return ['configured' => FALSE, 'provider' => '', 'label' => 'Drupal AI generation is not enabled', 'model' => '', 'test_fixture' => FALSE];
    }
    $default = $this->providers->getDefaultProviderForOperationType('chat');
    $id = $default['provider_id'] ?? '';
    $definition = $id ? $this->providers->getDefinition($id, FALSE) : NULL;
    return ['configured' => (bool) ($definition && !empty($default['model_id'])), 'provider' => $id, 'label' => $definition ? (string) $definition['label'] : 'No default Chat provider configured', 'model' => $default['model_id'] ?? '', 'test_fixture' => $id === 'openui_umami_fixture'];
  }

  public function stream(string $system, string $prompt): iterable {
    if (!$this->providers) {
      throw new \InvalidArgumentException('Enable Drupal AI and configure a default Chat provider to use optional generation.');
    }
    $default = $this->providers->getDefaultProviderForOperationType('chat');
    if (empty($default['provider_id']) || empty($default['model_id'])) {
      throw new \InvalidArgumentException('Configure a default Chat provider and model in Drupal AI to generate a recipe preview.');
    }
    $provider = $this->providers->createInstance($default['provider_id']);
    $configuration = $provider->getConfiguration();
    $available = $provider->getAvailableConfiguration('chat', $default['model_id']);
    // Providers name token budgets differently. Override only a parameter
    // explicitly advertised by this provider/model, preserving smaller limits.
    foreach (['max_tokens', 'max_completion_tokens', 'max_output_tokens'] as $name) {
      if (isset($available[$name])) {
        $configured = $configuration[$name] ?? $available[$name]['default'] ?? 4096;
        $configuration[$name] = min(4096, max(1, (int) $configured));
        break;
      }
    }
    $provider->setConfiguration($configuration);
    $input = new ChatInput([new ChatMessage('user', $prompt)]);
    $input->setSystemPrompt($system);
    $input->setStreamedOutput(TRUE);
    $output = $provider->chat($input, $default['model_id'], ['openui_umami'])->getNormalized();
    if ($output instanceof StreamedChatMessageIteratorInterface) {
      foreach ($output as $chunk) {
        yield (string) $chunk->getText();
      }
    }
    else {
      yield (string) $output->getText();
    }
  }

}
