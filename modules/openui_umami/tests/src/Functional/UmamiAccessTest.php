<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_umami\Functional;

use Drupal\Core\Entity\Entity\EntityViewDisplay;
use Drupal\Core\Entity\Entity\EntityViewMode;
use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/** Proves the ordinary Drupal block and authenticated streaming HTTP boundary. */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class UmamiAccessTest extends BrowserTestBase {

  protected static $modules = ['openui_umami_test', 'basic_auth'];
  protected $defaultTheme = 'stark';

  public function testNativeBlockAndHttpAuthorization(): void {
    $this->drupalCreateContentType(['type' => 'recipe']);
    EntityViewMode::create(['id' => 'node.card', 'targetEntityType' => 'node', 'label' => 'Card'])->save();
    EntityViewDisplay::create(['targetEntityType' => 'node', 'bundle' => 'recipe', 'mode' => 'card', 'status' => TRUE])->save();
    $node = $this->drupalCreateNode(['type' => 'recipe', 'title' => 'A real published recipe', 'status' => 1]);
    $draft = $this->drupalCreateNode(['type' => 'recipe', 'title' => 'Hidden recipe draft', 'status' => 0]);
    $this->drupalPlaceBlock('system_main_block');
    $this->drupalPlaceBlock('openui_umami_ask', ['label' => 'Ask this site']);
    $this->config('ai.settings')->set('default_providers.chat', ['provider_id' => 'openui_umami_fixture', 'model_id' => 'fixture'])->save();
    $client = $this->getSession()->getDriver()->getClient();
    $url = $this->buildUrl('/openui/umami/generate');
    $body = json_encode(['prompt' => 'Show me quick dinners for four.', 'context' => ['mode' => 'discovery']]);
    $headers = ['CONTENT_TYPE' => 'application/json'];
    $client->request('POST', $url, [], [], $headers, $body);
    $this->assertSession()->statusCodeEquals(401);
    $this->drupalLogin($this->drupalCreateUser(['access content', 'use mcp apps composer', 'generate openui umami']));
    $this->drupalGet($node->toUrl());
    $this->assertSession()->elementNotExists('css', '[data-openui-umami]');
    $client->request('POST', $url, [], [], $headers, $body);
    $this->assertSession()->statusCodeEquals(403);
    $this->drupalLogout();
    $this->drupalLogin($this->drupalCreateUser(['access content', 'use mcp apps composer', 'generate openui umami', 'render openui content']));
    $this->drupalGet($node->toUrl());
    $this->assertSession()->statusCodeEquals(200);
    $this->assertSession()->pageTextContains('A real published recipe');
    $this->assertSession()->elementExists('css', '[data-openui-umami] form[data-openui-umami-form]');
    $this->assertSession()->elementExists('css', 'textarea[data-openui-umami-prompt]');
    $this->assertSession()->elementExists('css', 'input[type="button"][data-openui-umami-compare][disabled]');
    $this->assertSession()->elementExists('css', 'input[type="button"][data-openui-umami-stop][hidden]');
    $this->assertSession()->elementExists('css', '[data-openui-umami-output]');
    // The form must load its real Drupal library, not just emit boot settings.
    $this->assertNotEmpty($this->container->get('library.discovery')->getLibraryByName('openui_umami', 'ask'));
    $this->assertSession()->elementExists('css', 'script[src*="/openui_umami/dist/ask.js"]');
    $this->assertSession()->elementExists('css', 'link[rel="stylesheet"][href*="/openui_umami/dist/ask.css"]');
    // Render the fallback as an actual noscript element, so it is hidden when
    // JavaScript runs instead of appearing as an unconditional warning.
    $this->assertSession()->elementTextContains('css', '[data-openui-umami-form] noscript', 'Enable JavaScript to ask this site, or browse the recipes below.');
    $settings = $this->getDrupalSettings()['openuiUmami'];
    $this->assertTrue($settings['boot']['generation']['test_fixture']);
    $this->assertArrayHasKey($node->id(), $settings['catalog']['recipes']);
    $this->assertArrayNotHasKey($draft->id(), $settings['catalog']['recipes']);
    $this->assertSame(['entity_id', 'title', 'url'], array_keys($settings['catalog']['recipes'][$node->id()]));
    $this->assertArrayNotHasKey('umami_config', $settings['boot'], 'Do not send duplicate catalog facts on the page.');
    $this->assertNull($settings['boot']['example'], 'This site has no classified quick main courses for an example.');
    $client->request('POST', $url, [], [], $headers, $body);
    $this->assertSession()->statusCodeEquals(403);
    $headers['HTTP_X_CSRF_TOKEN'] = $settings['token'];
    $client->request('POST', $url, [], [], $headers, $body);
    $this->assertSession()->statusCodeEquals(200);
    $this->assertStringStartsWith('application/x-ndjson', $client->getResponse()->getHeader('Content-Type'));
    $events = array_map(static fn(string $line): array => json_decode($line, TRUE, 512, JSON_THROW_ON_ERROR), explode("\n", trim($client->getResponse()->getContent())));
    $this->assertSame('done', end($events)['type']);
    $this->assertStringContainsString('openui_content:entity', end($events)['source']);
    $renderUrl = $this->buildUrl('/openui/umami/render');
    $tree = [['component' => 'openui_content:entity', 'props' => ['entity_type' => 'node', 'entity_id' => (string) $node->id(), 'view_mode' => 'card'], 'slots' => []]];
    $client->request('POST', $renderUrl, [], [], $headers, json_encode(['operation' => 'preview', 'arguments' => ['session_id' => $settings['boot']['session_id'], 'composition' => $tree]]));
    $this->assertSession()->statusCodeEquals(200);
    $preview = json_decode($client->getResponse()->getContent(), TRUE, 512, JSON_THROW_ON_ERROR);
    $this->assertStringContainsString('A real published recipe', $preview['html']);
    $this->assertSame([(string) $node->id()], $preview['entity_ids']);
    $this->assertNotEmpty($preview['navigation']);
    $client->request('POST', $url, [], [], $headers, json_encode(['prompt' => 'test:failure']));
    $this->assertStringContainsString('"type":"error"', $client->getResponse()->getContent());
    $this->assertStringNotContainsString('secret-test-credential', $client->getResponse()->getContent());
    $client->request('POST', $url, [], [], $headers, json_encode(['prompt' => 'Find', 'context' => ['entity_ids' => [(string) $draft->id()]]]));
    $this->assertSession()->statusCodeEquals(400);
    $client->request('POST', $url, [], [], $headers, str_repeat('x', 8193));
    $this->assertSession()->statusCodeEquals(413);
  }

}
