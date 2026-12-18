<?php

declare(strict_types=1);

use Drupal\Core\DrupalKernel;
use Drupal\node\Entity\Node;
use Symfony\Component\HttpFoundation\Request;

ini_set('memory_limit', '384M');
chdir(__DIR__);
$loader = require __DIR__ . '/autoload.php';
$request = Request::create('https://localhost/');
$kernel = DrupalKernel::createFromRequest($request, $loader, 'prod');
$kernel->boot();
$kernel->preHandle($request);
$kernel->getContainer()->get('router.request_context')->fromRequest($request);
$account = user_load_by_name('umami_demo');
if (!$account || $account->hasPermission('administer permissions')) {
  throw new RuntimeException('The local Umami reader account is unavailable.');
}
$kernel->getContainer()->get('account_switcher')->switchTo($account);
$renderer = \Drupal::service('openui_umami.renderer');
$catalog = \Drupal::service('openui_umami.catalog');
$call = json_decode(file_get_contents('php://input'), TRUE, 24, JSON_THROW_ON_ERROR);
switch ($call['method']) {
  case 'start':
    $session = $renderer->start();
    $result = [
      'session_id' => $session['session_id'],
      'catalog' => $session['catalog'],
      'recipes' => array_values($catalog->catalog()['recipes']),
    ];
    break;

  case 'preview':
    $result = $renderer->preview($call['session_id'], $call['composition']);
    break;

  case 'asset':
    $result = $renderer->asset($call['session_id'], $call['asset_id'], $call['offset']);
    break;

  case 'detail':
    $id = $call['id'];
    $result = $catalog->select([$id])[$id];
    $field = Node::load($id)->get('field_recipe_instruction');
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

  default:
    throw new InvalidArgumentException('Unknown sandbox request.');
}
echo json_encode($result, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
