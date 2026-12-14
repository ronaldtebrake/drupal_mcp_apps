<?php

declare(strict_types=1);

/** No model call: verify this disposable site's selected installation mode. */
$sitePath = dirname(DRUPAL_ROOT);
$site = json_decode(file_get_contents($sitePath . '/private/site.json'), TRUE, 512, JSON_THROW_ON_ERROR);
$mcp = !empty($site['mcp']);
$required = ['demo_umami_content', 'openui', 'openui_content', 'openui_umami', 'navigation', 'basic_auth', 'serialization'];
if ($mcp) {
  $required = array_merge($required, ['openui_umami_mcp', 'openui_mcp', 'mcp_server', 'tool', 'mcp_server_tool_bridge']);
}
foreach ($required as $module) {
  if (!\Drupal::moduleHandler()->moduleExists($module)) {
    throw new RuntimeException('A required demo module is disabled: ' . $module);
  }
}
$excluded = ['ai', 'openui_umami_test', 'mcp_apps', 'mcp_apps_openui'];
if (!$mcp) {
  $excluded = array_merge($excluded, ['openui_mcp', 'mcp_server', 'tool', 'mcp_server_tool_bridge']);
}
foreach ($excluded as $module) {
  if (\Drupal::moduleHandler()->moduleExists($module)) {
    throw new RuntimeException('An excluded module is enabled in the key-free setup: ' . $module);
  }
}
$theme = \Drupal::config('system.theme');
if (\Drupal::installProfile() !== 'demo_umami' || $theme->get('admin') !== 'claro' || $theme->get('default') !== 'umami') {
  throw new RuntimeException('The expected native Drupal themes are not configured.');
}
$account = user_load_by_name('umami_demo');
foreach (['use mcp apps composer', 'render openui content', 'generate openui umami', 'access navigation', 'view the administration theme'] as $permission) {
  if (!$account || !$account->hasPermission($permission)) {
    throw new RuntimeException('The demo account is missing a required permission.');
  }
}
if ($account->hasPermission('administer permissions') || $account->hasPermission('administer ai')) {
  throw new RuntimeException('The demonstrator must not have administration permissions.');
}
if ($mcp) {
  if (!$account->hasPermission('access mcp server') || !\Drupal::config('mcp_server.resource_providers')->get('plugins.openui_umami.enabled')) {
    throw new RuntimeException('The MCP account permission and Umami resource provider must be enabled.');
  }
  if (!is_file($sitePath . '/patches.lock.json')) {
    throw new RuntimeException('The MCP setup must retain its checksum-pinned Composer patch lock.');
  }
}
$recipes = \Drupal::entityQuery('node')->accessCheck(FALSE)->condition('type', 'recipe')->condition('status', 1)->count()->execute();
if ($recipes < 2) {
  throw new RuntimeException('The stock Umami profile must import its recipe nodes.');
}
$mainBlocks = \Drupal::entityTypeManager()->getStorage('block')->loadByProperties(['theme' => 'umami', 'plugin' => 'system_main_block', 'status' => TRUE]);
if (count($mainBlocks) !== 1 || !\Drupal::config('navigation.block_layout')->get('sections')) {
  throw new RuntimeException('Drupal content blocks or Navigation layout are missing.');
}
$ask = \Drupal\block\Entity\Block::load('umami_openui_ask');
if (!$ask || !$ask->status() || $ask->getPluginId() !== 'openui_umami_ask' || ($ask->getVisibility()['request_path']['pages'] ?? '') !== '/recipes') {
  throw new RuntimeException('Place the ordinary Ask this site block on the existing recipe listing.');
}
$bindings = \Drupal::config('openui_content.settings')->get('bindings') ?? [];
$recipeBindings = array_filter($bindings, static fn(array $rule): bool => ($rule['entity_type'] ?? '') === 'node' && ($rule['bundle'] ?? '') === 'recipe' && !array_diff(['card', 'full'], $rule['view_modes'] ?? []) && !array_diff(\Drupal\openui_umami\UmamiCatalog::FIELDS, $rule['fields'] ?? []));
if (!$recipeBindings) {
  throw new RuntimeException('The recipe view modes and approved fields need an explicit content binding policy.');
}
$status = \Drupal::service('openui_umami.model')->status();
if (!\Drupal::getContainer()->getParameter('session.storage.options')['name_suffix']) {
  throw new RuntimeException('The local demo needs a unique session name to avoid cross-port cookie collisions.');
}
if ($status['test_fixture']) {
  throw new RuntimeException('A deterministic test provider cannot be used for this demo setup.');
}
$switcher = \Drupal::service('account_switcher');
$switcher->switchTo($account);
try {
  $boot = \Drupal::service('openui_umami.renderer')->start();
  if (empty($boot['example']['discovery']['source']) || empty($boot['example']['comparison']['patch'])) {
    throw new RuntimeException('The demo account needs two published Umami main courses for four within 30 minutes.');
  }
}
finally {
  $switcher->switchBack();
}
echo 'PASS: stock Umami profile and recipes, ' . ($mcp ? 'MCP configuration and HTTP OpenUI' : 'HTTP OpenUI') . ', limited account, Navigation, and no Drupal AI or test provider.' . "\n";
echo "Replay stream and Compare recipes are ready. Neither option calls a model.\n";
echo "The examples require no model provider or API key.\n";
