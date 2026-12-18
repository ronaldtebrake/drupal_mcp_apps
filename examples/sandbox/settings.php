<?php

// This file exists only in the WebAssembly filesystem. It never serves HTTP.
$databases['default']['default'] = [
  'driver' => 'sqlite',
  'database' => '/site/umami.sqlite',
  'namespace' => 'Drupal\\sqlite\\Driver\\Database\\sqlite',
  'autoload' => 'core/modules/sqlite/src/Driver/Database/sqlite/',
  'prefix' => '',
];
$settings['hash_salt'] = file_get_contents('/tmp/salt');
$settings['trusted_host_patterns'] = ['^localhost$'];
$settings['file_temp_path'] = '/tmp';
$settings['file_private_path'] = '/tmp/private';
$settings['config_sync_directory'] = '/tmp/sync';
$settings['update_free_access'] = FALSE;
$settings['extension_discovery_scan_tests'] = FALSE;

// PHP-WASM cannot switch native fiber stacks. Keep this isolated comparison
// synchronous, with the usual Drupal render contexts, templates and caches.
class SandboxRenderer extends \Drupal\Core\Render\Renderer {
  public function executeInRenderContext(\Drupal\Core\Render\RenderContext $context, callable $callable) {
    $previous = $this->getCurrentRenderContext();
    $this->setCurrentRenderContext($context);
    try {
      return $callable();
    }
    finally {
      $this->setCurrentRenderContext($previous);
    }
  }
}

class SandboxServiceProvider extends \Drupal\Core\DependencyInjection\ServiceProviderBase {
  public function alter(\Drupal\Core\DependencyInjection\ContainerBuilder $container) {
    $container->getDefinition('renderer')->setClass(SandboxRenderer::class);
  }
}
$GLOBALS['conf']['container_service_providers']['umami'] = SandboxServiceProvider::class;
