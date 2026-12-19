<?php

declare(strict_types=1);

use Drupal\canvas\AutoSave\AutoSaveManager;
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
  case 'elements_start':
    $boot = $composer->open('OpenUI elements', 'umami', '', 'elements')['ui'];
    $result = ['session_id' => $boot['session_id'], 'catalog' => $boot['catalog']];
    break;

  case 'elements_preview':
    $result = $composer->preview($call['session_id'], $call['composition'], ['openui_content/host'], 'elements')['ui'];
    break;

  case 'elements_asset':
    $result = $composer->asset($call['session_id'], $call['asset_id'], $call['offset'], 'elements')['ui'];
    break;

  case 'live_start':
    $boot = $composer->open('Live OpenUI elements', 'umami', '', 'live')['ui'];
    $result = ['session_id' => $boot['session_id'], 'catalog' => $boot['catalog']];
    break;

  case 'live_preview':
    $result = $composer->preview($call['session_id'], $call['composition'], ['openui_content/host'], 'live')['ui'];
    break;

  case 'live_asset':
    $result = $composer->asset($call['session_id'], $call['asset_id'], $call['offset'], 'live')['ui'];
    break;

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

  case 'filters':
    $result = \Drupal::service('openui_views.query')->describe('quick_recipes');
    break;

  case 'revise':
    // Only the explicit studio form edits these local English fixtures.
    // Never interpret model output or accept arbitrary fields, IDs or HTML.
    $id = $call['id'];
    $minutes = $call['minutes'];
    $name = trim($call['title']);
    $difficulty = $call['difficulty'];
    if ($spanish || !in_array($id, ['1', '3', '4', '6', '7', '20'], TRUE)
      || !is_int($minutes) || $minutes < 1 || $minutes > 120
      || $name === '' || mb_strlen($name) > 65 || preg_match('/[<>\p{C}]/u', $name) !== 0
      || !in_array($difficulty, ['easy', 'medium', 'hard'], TRUE)) {
      throw new InvalidArgumentException('The local recipe change is not allowed.');
    }
    $catalog->select([$id]);
    $recipe = Node::load($id);
    if (!$recipe->access('update') || !$recipe->get('title')->access('edit')
      || !$recipe->get('field_preparation_time')->access('edit') || !$recipe->get('field_difficulty')->access('edit')
      || !$account->hasPermission('use editorial transition publish')) {
      throw new InvalidArgumentException('Recipe editing is unavailable.');
    }
    $recipe->setTitle($name)->set('field_difficulty', $difficulty)->set('field_preparation_time', $minutes);
    $recipe->setNewRevision(TRUE);
    $recipe->setRevisionUserId($account->id());
    $recipe->set('moderation_state', 'published');
    if (count($recipe->validate())) {
      throw new InvalidArgumentException('The recipe could not be validated.');
    }
    $recipe->save();
    $result = ['revision' => $recipe->getRevisionId(), 'recipe' => $catalog->select([$id])[$id]];
    break;

  case 'review':
    $result = \Drupal::service('openui_drafts.collection')->review($call['session_id'], $call['title']);
    break;

  case 'create':
    $drafts = \Drupal::service('openui_drafts.collection');
    $draft = $drafts->create($call['session_id'], $call['token']);
    $result = $drafts->snapshot((string) $draft->id());
    break;

  case 'menu':
    $result = \Drupal::service('openui_drafts.collection')->snapshot($call['id'], $call['mode']);
    break;

  case 'canvas_create':
  case 'canvas_open':
  case 'canvas_reorder':
  case 'canvas_mode':
    // The browser can move a block or choose an approved display. Only
    // Drupal supplies the node references and the rest of the block inputs.
    $pages = \Drupal::service('openui_drafts_canvas.pages');
    $storage = \Drupal::entityTypeManager()->getStorage('canvas_page');
    if ($call['method'] === 'canvas_create') {
      $snapshot = \Drupal::service('openui_drafts.collection')->snapshot($call['collection']);
      $page = $pages->create(Node::load($snapshot['id']));
    }
    else {
      $page = $storage->loadUnchanged($call['id']);
      if (!$page || $page->isPublished() || !$page->access('update')) {
        throw new RuntimeException('This page is unavailable.');
      }
      if ($call['method'] === 'canvas_reorder') {
        $page = $pages->reorder($page, $call['order'], $call['revision']);
      }
      elseif ($call['method'] === 'canvas_mode') {
        // items() checks ownership, edit rights and the entire component tree.
        $catalog->select(array_column($pages->items($page), 'id'));
        if ((int) $page->getRevisionId() !== ($call['revision'] ?? NULL)
          || !$page->isDefaultTranslation() || count($page->getTranslationLanguages()) !== 1
          || !\Drupal::service(AutoSaveManager::class)->getAutoSaveEntity($page, TRUE)->isEmpty()) {
          throw new InvalidArgumentException('Reopen the current Canvas draft.');
        }
        $block = $page->getComponentTree()->getComponentTreeItemByUuid($call['uuid']);
        $mode = $call['mode'] ?? NULL;
        if (!$block || !in_array($mode, ['card', 'openui_guest', 'openui_kitchen', 'openui_shopping', 'openui_print'], TRUE)) {
          throw new InvalidArgumentException('Choose an existing recipe block and display.');
        }
        $inputs = $block->getInputs();
        $inputs['view_mode'] = $mode;
        $block->setInput($inputs);
        $pages->items($page);
        $page->setNewRevision();
        $page->setRevisionUserId($account->id());
        if (count($page->validate())) {
          throw new InvalidArgumentException('This display is unavailable.');
        }
        $transaction = \Drupal::database()->startTransaction();
        try {
          $page->save();
          $pages->items($storage->loadUnchanged($page->id()));
        }
        catch (Throwable $error) {
          $transaction->rollBack();
          throw $error;
        }
        unset($transaction);
      }
    }
    $page = $storage->loadUnchanged($page->id());
    $items = $pages->items($page);
    foreach ($page->getComponentTree() as $index => $block) {
      $items[$index]['mode'] = $block->getInputs()['view_mode'];
    }
    $catalog->select(array_column($items, 'id'));
    $result = [
      'id' => (string) $page->id(), 'revision' => (int) $page->getRevisionId(),
      'title' => $page->label(), 'published' => $page->isPublished(), 'items' => $items,
    ];
    break;

  default:
    throw new InvalidArgumentException('Unknown sandbox request.');
}
echo json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
