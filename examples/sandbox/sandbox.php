<?php

declare(strict_types=1);

use Drupal\Core\DrupalKernel;
use Drupal\node\Entity\Node;
use Symfony\Component\HttpFoundation\Request;

ini_set('memory_limit', '384M');
chdir(__DIR__);
$loader = require __DIR__ . '/autoload.php';
$call = json_decode(file_get_contents('php://input'), TRUE, 24, JSON_THROW_ON_ERROR);
if (!in_array($call['audience'] ?? 'en', ['en', 'es', 'limited'], TRUE)) {
  throw new InvalidArgumentException('Unknown preview account.');
}
$spanish = ($call['audience'] ?? '') === 'es';
$restricted = ($call['audience'] ?? '') === 'limited';
$request = Request::create($spanish ? 'https://localhost/es/' : 'https://localhost/en/');
$kernel = DrupalKernel::createFromRequest($request, $loader, 'prod');
$kernel->boot();
$kernel->preHandle($request);
$kernel->getContainer()->get('router.request_context')->fromRequest($request);
$stack = $kernel->getContainer()->get('request_stack');
if ($stack->getCurrentRequest() !== $request) {
  $stack->push($request);
}
$kernel->getContainer()->get('language_manager')->reset();
$account = user_load_by_name($restricted ? 'limited_reader' : 'umami_demo');
if (!$account || !$account->isActive() || $account->hasPermission('administer permissions')) {
  throw new RuntimeException('The local Umami reader account is unavailable.');
}
$kernel->getContainer()->get('account_switcher')->switchTo($account);
$renderer = \Drupal::service('openui_umami.renderer');
$catalog = \Drupal::service('openui_umami.catalog');
$composer = \Drupal::service('openui.composer');
if ($restricted && !in_array($call['method'], ['start', 'preview'], TRUE)) {
  throw new InvalidArgumentException('This reader can only request a preview.');
}
switch ($call['method']) {
  case 'start':
    if ($restricted) {
      // Give this account its own session. The renderer must check its
      // content permission even when a valid program is replayed.
      $boot = $composer->open('Restricted preview', 'umami', '')['ui'];
      $result = ['session_id' => $boot['session_id'], 'catalog' => $boot['catalog'], 'recipes' => []];
      break;
    }
    $session = $renderer->start();
    $result = [
      'session_id' => $session['session_id'],
      'catalog' => $session['catalog'],
      'recipes' => array_values($catalog->catalog()['recipes']),
    ];
    break;

  case 'preview':
    if ($restricted) {
      try {
        $composer->preview($call['session_id'], $call['composition']);
        throw new LogicException('A restricted account unexpectedly rendered the composition.');
      }
      catch (InvalidArgumentException $exception) {
        if ($exception->getMessage() !== 'Content rendering is not permitted.') {
          throw $exception;
        }
        $result = ['error' => 'This account has no permission to render Drupal content.', 'denied' => TRUE];
      }
      break;
    }
    $result = $renderer->preview($call['session_id'], $call['composition']);
    break;

  case 'asset':
    $result = $renderer->asset($call['session_id'], $call['asset_id'], $call['offset']);
    break;

  case 'detail':
    $id = $call['id'];
    $result = $catalog->select([$id])[$id];
    $field = \Drupal::service('entity.repository')->getTranslationFromContext(Node::load($id))->get('field_recipe_instruction');
    if (!$field->access('view')) {
      throw new RuntimeException('Instructions are unavailable.');
    }
    $document = new DOMDocument();
    $document->loadHTML('<meta charset="utf-8">' . $field->value, LIBXML_NONET | LIBXML_NOERROR);
    $result['instructions'] = [];
    foreach ((new DOMXPath($document))->query('//li | //p[not(ancestor::li)]') as $step) {
      $result['instructions'][] = trim($step->textContent);
    }
    break;

  case 'query':
    $result = \Drupal::service('openui_views.query')->execute($call['name'], $call['args']);
    break;

  case 'revise':
    // Only the explicit studio form edits the English soup fixture. Never
    // interpret model output or accept arbitrary fields, IDs or HTML.
    $soup = Node::load(4);
    $name = trim($call['title']);
    $difficulty = $call['difficulty'];
    if (!$soup->access('update') || !$soup->get('title')->access('edit') || !$soup->get('field_difficulty')->access('edit')
      || !$account->hasPermission('use editorial transition publish') || $spanish
      || $name === '' || mb_strlen($name) > 65 || preg_match('/[<>\p{C}]/u', $name) !== 0
      || !in_array($difficulty, ['easy', 'medium', 'hard'], TRUE)) {
      throw new InvalidArgumentException('The local recipe change is not allowed.');
    }
    $soup->setTitle($name)->set('field_difficulty', $difficulty);
    $soup->setNewRevision(TRUE);
    $soup->setRevisionUserId($account->id());
    $soup->set('moderation_state', 'published');
    if (count($soup->validate())) {
      throw new InvalidArgumentException('The recipe could not be validated.');
    }
    $soup->save();
    $result = ['revision' => $soup->getRevisionId(), 'title' => $soup->label(), 'difficulty' => $difficulty];
    break;

  case 'review':
    $result = \Drupal::service('openui_drafts.collection')->review($call['session_id'], $call['title']);
    break;

  case 'create':
    $draft = \Drupal::service('openui_drafts.collection')->create($call['session_id'], $call['token']);
    // Read the result back through Drupal storage before showing the receipt.
    $saved = \Drupal::entityTypeManager()->getStorage('node')->loadUnchanged($draft->id());
    if (!$saved || !$saved->access('view') || !$saved->access('update') || $saved->isPublished()) {
      throw new RuntimeException('Draft verification failed.');
    }
    $result = [
      'id' => $saved->id(), 'revision' => $saved->getRevisionId(), 'title' => $saved->label(),
      'published' => $saved->isPublished(), 'ids' => array_column($saved->get('field_openui_items')->getValue(), 'target_id'),
    ];
    break;

  default:
    throw new InvalidArgumentException('Unknown sandbox request.');
}
echo json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
