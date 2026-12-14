<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_umami_mcp\Kernel;

use Drupal\Core\Session\AnonymousUserSession;
use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Entity\Entity\EntityViewMode;
use Drupal\KernelTests\KernelTestBase;
use Drupal\node\Entity\Node;
use Drupal\node\Entity\NodeType;
use Drupal\Tests\user\Traits\UserCreationTrait;
use Mcp\Server\ClientGateway;
use Mcp\Server\Session\SessionInterface;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/** Tests discovery and access for the optional umami adapter. */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class UmamiMcpTest extends KernelTestBase {
  use UserCreationTrait;

  protected bool $usesSuperUserAccessPolicy = FALSE;
  protected static $modules = ['system', 'user', 'field', 'text', 'filter', 'node', 'file', 'block', 'serialization', 'layout_discovery', 'tool', 'mcp_server', 'mcp_server_tool_bridge', 'openui', 'openui_content', 'openui_mcp', 'openui_umami', 'openui_umami_mcp'];

  protected function setUp(): void {
    parent::setUp();
    $this->installEntitySchema('user');
    $this->installEntitySchema('node');
    $this->installSchema('node', ['node_access']);
    $this->installConfig(['system', 'user', 'node', 'field', 'filter', 'mcp_server', 'openui', 'openui_content', 'openui_mcp', 'openui_umami']);
    $this->container->get('theme_installer')->install(['stark']);
    $this->config('system.theme')->set('default', 'stark')->save();
    NodeType::create(['type' => 'recipe', 'name' => 'Recipe'])->save();
    NodeType::create(['type' => 'article', 'name' => 'Article'])->save();
    EntityViewMode::create(['id' => 'node.card', 'targetEntityType' => 'node', 'label' => 'Card'])->save();
    EntityViewDisplay::create(['targetEntityType' => 'node', 'bundle' => 'recipe', 'mode' => 'card', 'status' => TRUE])->save();
    $this->container->get('module_handler')->loadInclude('openui_umami', 'install');
    openui_umami_install();
  }

  public function testUmamiPermissionsAndDiscovery(): void {
    $tools = $this->container->get('plugin.manager.mcp_server.tool');
    $resource = $this->container->get('plugin.manager.mcp_server.resource_provider')->createInstance('openui_umami');
    $gateway = new ClientGateway($this->createStub(SessionInterface::class));
    $accounts = [new AnonymousUserSession(), $this->createUser([]), $this->createUser(['use mcp apps composer']), $this->createUser(['generate openui umami']), $this->createUser(['generate openui umami', 'use mcp apps composer']), $this->createUser(['generate openui umami', 'use mcp apps composer', 'render openui content'])];
    foreach ($accounts as $index => $account) {
      $allowed = $index === 5;
      $this->setCurrentUser($account);
      foreach (['openui_umami_catalog', 'openui_umami_open', 'openui_umami_generate', 'openui_umami_render'] as $name) {
        $tool = $tools->createInstance($name);
        $this->assertTrue($tool->isEnabled());
        $access = $tool->checkAccess($account);
        $this->assertSame($allowed, $access->isAllowed());
        $this->assertContains('user', $access->getCacheContexts());
        if (!$allowed) {
          $this->assertTrue($tool->execute([], $gateway)->isError);
        }
      }
      $this->assertSame($allowed, $resource->checkAccess('ui://drupal/openui-umami', $account)->isAllowed());
      $this->assertFalse($resource->checkAccess('ui://drupal/unrelated', $account)->isAllowed());
    }
    foreach (['openui_umami_generate', 'openui_umami_render'] as $name) {
      $this->assertSame(['app'], $tools->getDefinition($name)->meta['ui']['visibility']);
    }
    $this->assertSame([], $tools->getDefinition('openui_umami_catalog')->meta);
    $this->assertArrayNotHasKey('visibility', $tools->getDefinition('openui_umami_open')->meta['ui']);
    $content = $resource->getResourceContent('ui://drupal/openui-umami')->toResourceContents();
    $this->assertSame('text/html;profile=mcp-app', $content['mimeType']);
    $this->assertSame([], $content['_meta']['ui']['csp']['connectDomains']);
    $this->assertSame(['blob:', 'data:'], $content['_meta']['ui']['csp']['resourceDomains']);
    $this->assertNull($resource->getResourceContent('ui://drupal/unrelated'));
    $renderer = $tools->createInstance('openui_umami_render');
    foreach ([
      [],
      ['operation' => 'delete', 'arguments' => []],
      ['operation' => 'start', 'arguments' => ['theme' => []]],
      ['operation' => 'preview', 'arguments' => []],
      ['operation' => 'preview', 'arguments' => ['session_id' => 'test', 'composition' => 'Page([])']],
      ['operation' => 'asset', 'arguments' => ['session_id' => 'test', 'asset_id' => 'test', 'offset' => -1]],
    ] as $invalid) {
      $this->assertTrue($renderer->execute($invalid, $gateway)->isError);
    }
  }

  public function testAgentCatalogAndUntrustedSourceWorkWithoutDrupalAi(): void {
    $this->assertFalse($this->container->has('ai.provider'));
    $this->assertFalse($this->container->get('module_handler')->moduleExists('ai'));
    $this->setCurrentUser($this->createUser(['access content', 'generate openui umami', 'use mcp apps composer', 'render openui content']));
    $ids = [];
    foreach ([['First published recipe', 'recipe', 1], ['Second published recipe', 'recipe', 1], ['Secret draft', 'recipe', 0], ['Unrelated article', 'article', 1]] as [$title, $type, $status]) {
      $node = Node::create(['type' => $type, 'title' => $title, 'status' => $status]);
      $node->save();
      $ids[] = (string) $node->id();
    }
    $tools = $this->container->get('plugin.manager.mcp_server.tool');
    $gateway = new ClientGateway($this->createStub(SessionInterface::class));
    $catalog = $tools->createInstance('openui_umami_catalog');
    $result = $catalog->execute([], $gateway);
    $this->assertFalse($result->isError);
    $this->assertNull($result->meta, 'A catalog result does not open or advertise an app.');
    $data = $result->structuredContent;
    $this->assertSame(array_slice($ids, 0, 2), array_column($data['recipes'], 'entity_id'));
    foreach ($data['recipes'] as $recipe) {
      $this->assertArrayNotHasKey('url', $recipe);
      $this->assertArrayNotHasKey('image', $recipe);
      $this->assertArrayNotHasKey('servings', $recipe, 'Do not invent missing facts.');
    }
    $id = 'tool_api__component_composer_open';
    $viewer = $tools->hasDefinition($id) ? $tools->createInstance($id) : NULL;
    $can_open = $viewer && $viewer->isEnabled() && $viewer->checkAccess($this->container->get('current_user'))->isAllowed();
    $this->assertSame($can_open ? $id : 'openui_umami_open', $data['next_tool']);
    $this->assertSame($can_open, str_contains($result->content[0]->text, '@ToAssistant'));
    $this->assertSame($can_open, str_contains($result->content[0]->text, 'Page([cards, layout, toggle, ask])'));
    $this->assertStringContainsString('"entity_id":"' . $ids[0] . '"', $data['openui']['example']);
    $this->assertStringContainsString('openui_content:columns', $data['openui']['example']);
    $this->assertStringNotContainsString('Secret draft', $result->content[0]->text);
    $this->assertStringNotContainsString('Unrelated article', $result->content[0]->text);
    $this->assertSame($data, json_decode($result->content[0]->text, TRUE));
    $this->assertTrue($catalog->execute(['query' => 'unused'], $gateway)->isError);

    $open = $tools->createInstance('openui_umami_open');
    $empty = $open->execute([], $gateway);
    $this->assertFalse($empty->isError);
    $this->assertFalse($empty->meta['ui']['generation']['configured']);
    $this->assertArrayNotHasKey('agent_program', $empty->meta['ui']);
    $explicitEmpty = $open->execute(['program' => ''], $gateway);
    $this->assertTrue($explicitEmpty->isError, 'An explicitly empty program must not start the example.');
    $this->assertTrue($open->execute(['program' => "  \n"], $gateway)->isError);
    $this->assertNull($explicitEmpty->meta['ui'] ?? NULL);
    $program = $data['openui']['example'];
    $opened = $open->execute(['program' => $program, 'question' => 'Find recipes.', 'theme' => 'stark'], $gateway);
    $this->assertFalse($opened->isError);
    $this->assertSame($program, $opened->meta['ui']['agent_program']);
    $this->assertSame('Find recipes.', $opened->meta['ui']['question']);
    $this->assertSame('', $opened->meta['ui']['program']);
    $this->assertSame([], $opened->meta['ui']['tree']);
    $unparsed = $open->execute(['program' => '<script>untrusted source</script>'], $gateway);
    $this->assertFalse($unparsed->isError, 'The app parser, not PHP, validates the OpenUI source.');
    $this->assertSame('', $unparsed->meta['ui']['program']);
    foreach ([['program' => NULL], ['program' => []], ['program' => str_repeat('é', 32769)], ['program' => "\xFF"], ['question' => str_repeat('x', 4001)], ['theme' => str_repeat('x', 81)], ['other' => TRUE]] as $invalid) {
      $this->assertTrue($open->execute($invalid, $gateway)->isError);
    }
    $events = iterator_to_array($this->container->get('openui_umami.generator')->stream('Find recipes.'), FALSE);
    $this->assertSame('error', end($events)['type'], 'Optional generation fails safely without preventing catalog or native rendering.');
    $this->assertSame([], array_filter($events, static fn(array $event): bool => $event['type'] === 'source'));
    for ($index = 0; $index < 26; $index++) {
      Node::create(['type' => 'recipe', 'title' => 'Recipe ' . $index, 'status' => 1])->save();
    }
    $bounded = $catalog->execute([], $gateway);
    $this->assertCount(24, $bounded->structuredContent['recipes']);
    $this->assertLessThanOrEqual(65536, strlen($bounded->content[0]->text));
  }

}
