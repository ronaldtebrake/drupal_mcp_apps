<?php

declare(strict_types=1);

use Drupal\user\Entity\Role;
use Drupal\user\Entity\User;
use Drupal\block\Entity\Block;

$target = getenv('OPENUI_DEMO_ROOT');
if (!$target || !is_file($target . '/private/demo-credentials.json')) {
  throw new RuntimeException('Run this helper only through the disposable site bootstrap.');
}
if (realpath(DRUPAL_ROOT) !== realpath($target . '/web')) {
  throw new RuntimeException('Refusing to configure a different Drupal site.');
}
$credentials = json_decode(file_get_contents($target . '/private/demo-credentials.json'), TRUE, 512, JSON_THROW_ON_ERROR);
$site = json_decode(file_get_contents($target . '/private/site.json'), TRUE, 512, JSON_THROW_ON_ERROR);
if (Role::load('umami_demo') || user_load_by_name($credentials['username'])) {
  throw new RuntimeException('Refusing to overwrite an existing demo account.');
}
$role = Role::create(['id' => 'umami_demo', 'label' => 'Umami demonstrator']);
foreach (['use mcp apps composer', 'render openui content', 'generate openui umami', 'access navigation', 'access administration pages', 'view the administration theme', 'access content'] as $permission) {
  $role->grantPermission($permission);
}
if (!empty($site['mcp'])) {
  $role->grantPermission('access mcp server');
  $providers = \Drupal::configFactory()->getEditable('mcp_server.resource_providers');
  $plugins = $providers->get('plugins') ?? [];
  $plugins['openui_umami'] = ['id' => 'openui_umami', 'enabled' => TRUE, 'configuration' => []];
  $providers->set('plugins', $plugins)->save();
}
$role->save();
$user = User::create(['name' => $credentials['username'], 'mail' => 'umami-demo@example.invalid', 'status' => 1, 'roles' => ['umami_demo']]);
$user->setPassword($credentials['password'])->save();
// The stock profile owns its recipe content, themes, view displays, page paths,
// menus and block layout. Only the optional Ask Umami integration is added.
Block::create([
  'id' => 'umami_openui_ask',
  'theme' => 'umami',
  'region' => 'content',
  'plugin' => 'openui_umami_ask',
  'weight' => -20,
  'settings' => ['id' => 'openui_umami_ask', 'label' => 'Ask this site', 'label_display' => TRUE],
  'visibility' => ['request_path' => ['id' => 'request_path', 'negate' => FALSE, 'pages' => '/recipes']],
  'status' => TRUE,
])->save();
echo "Created a limited Ask Umami account. Stock profile content and presentation are preserved.\n";
