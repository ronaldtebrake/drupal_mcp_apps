<?php

declare(strict_types=1);

namespace Drupal\Tests\openui_playground\Functional;

use Drupal\Tests\BrowserTestBase;
use PHPUnit\Framework\Attributes\Group;
use PHPUnit\Framework\Attributes\RunTestsInSeparateProcesses;

/**
 * Tests permission checks and the account-specific playground bootstrap.
 */
#[Group('openui')]
#[RunTestsInSeparateProcesses]
final class PlaygroundAccessTest extends BrowserTestBase {

  /**
   * {@inheritdoc}
   */
  protected static $modules = ['openui_playground', 'openui_examples'];

  /**
   * {@inheritdoc}
   */
  protected $defaultTheme = 'stark';

  /**
   * Verifies an authorized account can discover SDCs without an MCP server.
   */
  public function testOptionalPlayground(): void {
    $this->assertFalse($this->container->get('module_handler')->moduleExists('mcp_server'));
    $this->drupalGet('/admin/content/openui/playground');
    $this->assertSession()->statusCodeEquals(403);
    $account = $this->drupalCreateUser(['use mcp apps composer']);
    $this->drupalLogin($account);
    $this->drupalGet('/admin/content/mcp-apps/composer');
    $this->assertSession()->addressEquals('/admin/content/openui/playground');
    $this->assertSession()->statusCodeEquals(200);
    preg_match('/window\.__DRUPAL_BROWSER_PREVIEW__=(.+?);<\/script>/', $this->getSession()->getPage()->getContent(), $matches);
    $data = json_decode($matches[1], TRUE, 512, JSON_THROW_ON_ERROR);
    $this->assertSame('/openui/render', $data['endpoint']);
    $this->assertSame((string) $account->id(), $data['account']);
    $this->assertTrue($data['boot']['catalog']['openui_examples:panel']['supported']);
    $this->assertArrayHasKey('content', $data['boot']['catalog']['openui_examples:panel']['slots']);
    $this->assertNotEmpty($data['token']);
    $this->assertNotEmpty($data['boot']['session_id']);
    $this->assertSame('openui_examples:panel', $data['boot']['tree'][0]['component']);
  }

}
