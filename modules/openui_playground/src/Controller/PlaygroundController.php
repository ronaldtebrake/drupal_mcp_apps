<?php

declare(strict_types=1);

namespace Drupal\openui_playground\Controller;

use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Access\CsrfTokenGenerator;
use Drupal\Core\Access\CsrfRequestHeaderAccessCheck;
use Drupal\Core\Url;
use Drupal\openui\BundleReader;
use Drupal\openui\Composer;
use Symfony\Component\DependencyInjection\ContainerInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\RedirectResponse;

/**
 * Optional development interface for the renderer's HTTP transport.
 */
final class PlaygroundController extends ControllerBase {

  public function __construct(private readonly BundleReader $bundles, private readonly Composer $composer, private readonly CsrfTokenGenerator $csrf) {}

  /**
   * {@inheritdoc}
   */
  public static function create(ContainerInterface $container): static {
    return new static($container->get('openui.bundle_reader'), $container->get('openui.composer'), $container->get('csrf_token'));
  }

  /**
   * Opens a private renderer session for the current user's playground.
   */
  public function page(Request $request): Response {
    $opened = $this->composer->open('Component preview', $request->query->get('theme', ''), '');
    $boot = json_encode([
      'account' => (string) $this->currentUser()->id(),
      'boot' => $opened['ui'],
      'endpoint' => Url::fromRoute('openui.render')->toString(),
      'token' => $this->csrf->get(CsrfRequestHeaderAccessCheck::TOKEN_KEY),
    ], JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_THROW_ON_ERROR);
    $html = $this->bundles->read('openui_playground', 'dist/playground.html');
    $head = '<script>window.__DRUPAL_BROWSER_PREVIEW__=' . $boot . ';</script></head>';
    return new Response(str_replace('</head>', $head, $html), 200, [
      'Cache-Control' => 'private, no-store',
      'Content-Type' => 'text/html; charset=UTF-8',
    ]);
  }

  /**
   * Redirects the original composer URL to the standalone playground.
   */
  public function legacy(): RedirectResponse {
    return new RedirectResponse(Url::fromRoute('openui_playground.page')->toString(), 302, ['Cache-Control' => 'private, no-store']);
  }

}
