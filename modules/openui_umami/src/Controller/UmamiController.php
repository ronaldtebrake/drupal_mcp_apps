<?php

declare(strict_types=1);

namespace Drupal\openui_umami\Controller;

use Drupal\Core\Controller\ControllerBase;
use Drupal\Core\Url;
use Drupal\openui_umami\UmamiGenerator;
use Drupal\openui_umami\UmamiRenderer;
use Symfony\Component\DependencyInjection\ContainerInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\StreamedResponse;
use Symfony\Component\HttpKernel\Exception\BadRequestHttpException;
use Symfony\Component\HttpKernel\Exception\HttpException;

/** Serves the optional recipe consumer and its narrow authenticated API. */
final class UmamiController extends ControllerBase {

  public function __construct(
    private readonly UmamiRenderer $renderer,
    private readonly UmamiGenerator $generator,
  ) {}

  public static function create(ContainerInterface $container): static {
    return new static($container->get('openui_umami.renderer'), $container->get('openui_umami.generator'));
  }

  public function generate(Request $request): StreamedResponse {
    $body = $this->body($request, 8192);
    if (array_diff(array_keys($body), ['prompt', 'context']) || !is_string($body['prompt'] ?? NULL) || !is_array($body['context'] ?? [])) {
      throw new BadRequestHttpException('Use a prompt and an optional recipe context.');
    }
    try {
      $this->generator->validateRequest($body['prompt'], $body['context'] ?? []);
    }
    catch (\InvalidArgumentException $error) {
      throw new BadRequestHttpException($error->getMessage(), $error);
    }
    // Release the browser session lock before a long provider request so that
    // progressive preview and asset requests can run for the same account.
    if ($request->hasSession()) {
      $request->getSession()->save();
    }
    return new StreamedResponse(function () use ($body): void {
      foreach ($this->generator->stream($body['prompt'], $body['context'] ?? []) as $event) {
        if (connection_aborted()) {
          break;
        }
        echo json_encode($event, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES) . "\n";
        if (ob_get_level()) {
          @ob_flush();
        }
        flush();
      }
    }, 200, ['Content-Type' => 'application/x-ndjson; charset=UTF-8', 'Cache-Control' => 'private, no-store', 'X-Accel-Buffering' => 'no', 'X-Content-Type-Options' => 'nosniff']);
  }

  public function render(Request $request): JsonResponse {
    $body = $this->body($request, 80000);
    try {
      if (array_diff(array_keys($body), ['operation', 'arguments']) || !is_string($body['operation'] ?? NULL) || !is_array($body['arguments'] ?? NULL)) {
        throw new \InvalidArgumentException('Use an operation and named arguments.');
      }
      $args = $body['arguments'];
      $allowed = match ($body['operation']) {
        'start' => ['theme'],
        'preview' => ['session_id', 'composition'],
        'asset' => ['session_id', 'asset_id', 'offset'],
        default => throw new \InvalidArgumentException('Unsupported recipe operation.'),
      };
      if (($args && array_is_list($args)) || array_diff(array_keys($args), $allowed)) {
        throw new \InvalidArgumentException('Use only the operation’s named arguments.');
      }
      if ($body['operation'] === 'start') {
        if (!is_string($args['theme'] ?? '') || strlen($args['theme'] ?? '') > 255) {
          throw new \InvalidArgumentException('Use an installed theme name.');
        }
        $result = $this->renderer->start($args['theme'] ?? '');
        if ($this->moduleHandler()->moduleExists('openui_drafts')) {
          $review = Url::fromRoute('openui_drafts.review', ['session_id' => $result['session_id']]);
          if ($review->access()) {
            $result['collection_url'] = $review->toString();
          }
        }
      }
      else {
        if (!is_string($args['session_id'] ?? NULL)) {
          throw new \InvalidArgumentException('Use a recipe session ID.');
        }
        if ($body['operation'] === 'preview') {
          if (!is_array($args['composition'] ?? NULL)) {
            throw new \InvalidArgumentException('Use a composition array.');
          }
          $result = $this->renderer->preview($args['session_id'], $args['composition']);
        }
        else {
          if (!is_string($args['asset_id'] ?? NULL) || !is_int($args['offset'] ?? NULL) || $args['offset'] < 0) {
            throw new \InvalidArgumentException('Use an attached asset ID and a nonnegative integer offset.');
          }
          $result = $this->renderer->asset($args['session_id'], $args['asset_id'], $args['offset']);
        }
      }
      return new JsonResponse($result, 200, ['Cache-Control' => 'private, no-store', 'X-Content-Type-Options' => 'nosniff']);
    }
    catch (\InvalidArgumentException $error) {
      return new JsonResponse(['error' => $error->getMessage()], 400, ['Cache-Control' => 'private, no-store']);
    }
  }

  private function body(Request $request, int $limit): array {
    if ($request->getContentTypeFormat() !== 'json') {
      throw new HttpException(415, 'Use application/json.');
    }
    if (strlen($request->getContent()) > $limit) {
      throw new HttpException(413, 'Umami request is too large.');
    }
    try {
      $body = json_decode($request->getContent(), TRUE, 64, JSON_THROW_ON_ERROR);
    }
    catch (\JsonException $error) {
      throw new BadRequestHttpException('Use a valid JSON request.', $error);
    }
    if (!is_array($body) || array_is_list($body)) {
      throw new BadRequestHttpException('Use a JSON request object.');
    }
    return $body;
  }

}
