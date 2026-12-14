<?php

declare(strict_types=1);

namespace Drupal\openui_umami_mcp\Plugin\mcp_server\ResourceProvider;

use Drupal\Core\Access\AccessResult;
use Drupal\Core\Access\AccessResultInterface;
use Drupal\Core\Session\AccountInterface;
use Drupal\Core\StringTranslation\TranslatableMarkup;
use Drupal\mcp_server\Attribute\ResourceProvider;
use Drupal\mcp_server\Plugin\ResourceProviderBase;
use Drupal\mcp_server\Resource\CacheableResourceContent;
use Drupal\openui_umami_mcp\Plugin\mcp_server\Tool\UmamiToolBase;
use Drupal\openui_mcp\AppResourceBuilder;
use Mcp\Schema\Extension\Apps\McpApps;
use Symfony\Component\DependencyInjection\ContainerInterface;

/**
 * Serves the shared umami UI as a self-contained MCP App.
 */
#[ResourceProvider(id: 'openui_umami', label: new TranslatableMarkup('OpenUI Umami'), description: new TranslatableMarkup('Native Drupal recipe interfaces composed by an MCP agent or opened from a prewritten example.'))]
final class UmamiResource extends ResourceProviderBase {

  private AppResourceBuilder $resources;

  public static function create(ContainerInterface $container, array $configuration, $plugin_id, $plugin_definition): static {
    $instance = parent::create($container, $configuration, $plugin_id, $plugin_definition);
    $instance->resources = $container->get('openui_mcp.resource_builder');
    return $instance;
  }

  public function getResources(): array {
    return [['uri' => UmamiToolBase::URI, 'name' => 'OpenUI Umami', 'mimeType' => McpApps::MIME_TYPE, 'meta' => ['ui' => McpApps::resourceMarker()]]];
  }

  public function checkAccess(string $uri, AccountInterface $account): AccessResultInterface {
    return AccessResult::allowedIf($uri === UmamiToolBase::URI && $account->isAuthenticated())
      ->andIf(AccessResult::allowedIfHasPermission($account, 'generate openui umami'))
      ->andIf(AccessResult::allowedIfHasPermission($account, 'render openui content'))
      ->andIf(AccessResult::allowedIfHasPermission($account, 'use mcp apps composer'))->cachePerUser();
  }

  public function getResourceContent(string $uri): ?CacheableResourceContent {
    return $uri === UmamiToolBase::URI ? $this->resources->build('openui_umami_mcp', 'dist/umami.html', $uri, [
      'prefersBorder' => FALSE,
      'csp' => ['connectDomains' => [], 'resourceDomains' => ['blob:', 'data:'], 'frameDomains' => ['blob:']],
    ]) : NULL;
  }

}
