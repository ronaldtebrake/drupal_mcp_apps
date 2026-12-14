<?php

declare(strict_types=1);

namespace Drupal\openui_umami;

use Drupal\Core\Session\AccountProxyInterface;
use Symfony\Component\HttpKernel\Exception\AccessDeniedHttpException;

/** Enforces the same account boundary for HTTP and MCP consumers. */
final class UmamiAccess {

  public function __construct(private readonly AccountProxyInterface $account) {}

  public function assertAllowed(): void {
    if (!$this->account->isAuthenticated() || !$this->account->hasPermission('generate openui umami') || !$this->account->hasPermission('use mcp apps composer') || !$this->account->hasPermission('render openui content')) {
      throw new AccessDeniedHttpException('Umami generation and renderer permissions are required.');
    }
  }

}
