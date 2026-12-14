<?php

declare(strict_types=1);

namespace Drupal\openui_umami_mcp\Plugin\mcp_server\Tool;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\mcp_server\Plugin\ToolPluginBase;
use Drupal\openui_umami\UmamiGenerator;
use Drupal\openui_umami\UmamiCatalog;
use Drupal\openui_umami\UmamiRenderer;
use Mcp\Schema\Content\TextContent;
use Mcp\Schema\Result\CallToolResult;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Account-scoped access and native umami service adapters.
 */
abstract class UmamiToolBase extends ToolPluginBase {

  public const URI = 'ui://drupal/openui-umami';

  protected UmamiRenderer $renderer;
  protected UmamiGenerator $generator;
  protected UmamiCatalog $catalog;

  public static function create(ContainerInterface $container, array $configuration, $plugin_id, $plugin_definition): static {
    $instance = parent::create($container, $configuration, $plugin_id, $plugin_definition);
    $instance->renderer = $container->get('openui_umami.renderer');
    $instance->generator = $container->get('openui_umami.generator');
    $instance->catalog = $container->get('openui_umami.catalog');
    return $instance;
  }

  protected function defaultConfiguration(): array {
    return ['enabled' => TRUE];
  }

  public function checkAccess(AccountInterface $account): AccessResultInterface {
    return AccessResult::allowedIf($account->isAuthenticated())
      ->andIf(AccessResult::allowedIfHasPermission($account, 'generate openui umami'))
      ->andIf(AccessResult::allowedIfHasPermission($account, 'render openui content'))
      ->andIf(AccessResult::allowedIfHasPermission($account, 'use mcp apps composer'))->cachePerUser();
  }

  protected function denied(): ?CallToolResult {
    return $this->checkAccess($this->currentUser)->isAllowed() ? NULL : CallToolResult::error([new TextContent('You do not have permission to use the umami demo.')]);
  }

  protected function result(array $ui, string $message, array $data = []): CallToolResult {
    return new CallToolResult([new TextContent($message)], structuredContent: $data ?: ['status' => 'ready'], meta: ['ui' => $ui]);
  }

  protected function failure(string $message): CallToolResult {
    return CallToolResult::error([new TextContent($message)]);
  }

}
