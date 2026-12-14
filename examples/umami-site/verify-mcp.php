<?php

declare(strict_types=1);

/** Verify authenticated MCP discovery and resource transport without an LLM. */
$site = realpath($argv[1] ?? '') ?: throw new RuntimeException('Select a generated judge site.');
$settings = json_decode(file_get_contents($site . '/private/site.json'), TRUE, 512, JSON_THROW_ON_ERROR);
$credentials = json_decode(file_get_contents($site . '/private/demo-credentials.json'), TRUE, 512, JSON_THROW_ON_ERROR);
$base = rtrim($settings['base_url'], '/');
$url = parse_url($base);
if (empty($settings['mcp']) || !in_array($url['host'] ?? '', ['127.0.0.1', 'localhost'], TRUE) || !in_array($url['scheme'] ?? '', ['http', 'https'], TRUE) || isset($url['user']) || isset($url['pass']) || ($credentials['base_url'] ?? '') !== $settings['base_url']) {
  throw new RuntimeException('Use a generated local MCP site.');
}

/** @return array{int, array, string} */
function request(string $url, array $headers, array $body): array {
  $responseHeaders = [];
  $curl = curl_init($url);
  curl_setopt_array($curl, [
    CURLOPT_POST => TRUE,
    CURLOPT_POSTFIELDS => json_encode($body, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES),
    CURLOPT_HTTPHEADER => array_merge(['Content-Type: application/json'], $headers),
    CURLOPT_RETURNTRANSFER => TRUE,
    CURLOPT_CONNECTTIMEOUT => 5,
    CURLOPT_TIMEOUT => 30,
    CURLOPT_FOLLOWLOCATION => FALSE,
    CURLOPT_HEADERFUNCTION => static function ($handle, string $line) use (&$responseHeaders): int {
      if (str_contains($line, ':')) {
        [$name, $value] = explode(':', $line, 2);
        $responseHeaders[strtolower(trim($name))][] = trim($value);
      }
      return strlen($line);
    },
  ]);
  $result = curl_exec($curl);
  $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
  curl_close($curl);
  if ($result === FALSE) throw new RuntimeException('The local HTTP verification request failed.');
  return [$status, $responseHeaders, $result];
}

[$status, $headers] = request($base . '/user/login?_format=json', [], ['name' => $credentials['username'], 'pass' => $credentials['password']]);
if ($status !== 200 || empty($headers['set-cookie'])) throw new RuntimeException('The limited demo account could not sign in.');
$cookie = implode('; ', array_map(static fn(string $value): string => explode(';', $value, 2)[0], $headers['set-cookie']));
$session = '';
$sequence = 0;
$rpc = static function (string $method, array $params = [], bool $notification = FALSE) use ($base, $cookie, &$session, &$sequence): array {
  $message = ['jsonrpc' => '2.0', 'method' => $method, 'params' => $params ?: (object) []];
  if (!$notification) $message['id'] = ++$sequence;
  $headers = ['Accept: application/json, text/event-stream', 'Cookie: ' . $cookie, 'MCP-Protocol-Version: 2025-03-26'];
  if ($session !== '') $headers[] = 'Mcp-Session-Id: ' . $session;
  [$status, $responseHeaders, $body] = request($base . '/mcp', $headers, $message);
  if ($status < 200 || $status >= 300) throw new RuntimeException('Authenticated MCP request failed: ' . $method . ' (HTTP ' . $status . ').');
  $session = $responseHeaders['mcp-session-id'][0] ?? $session;
  if ($notification) return [];
  if (str_contains($responseHeaders['content-type'][0] ?? '', 'text/event-stream')) {
    $result = NULL;
    foreach (preg_split('/\r?\n/', $body) as $line) {
      if (str_starts_with($line, 'data:')) {
        $event = json_decode(trim(substr($line, 5)), TRUE);
        if (($event['id'] ?? NULL) === $message['id']) $result = $event;
      }
    }
  }
  else $result = json_decode($body, TRUE);
  if (!is_array($result) || isset($result['error']) || !isset($result['result'])) throw new RuntimeException('Invalid MCP response: ' . $method);
  return $result['result'];
};
$rpc('initialize', ['protocolVersion' => '2025-03-26', 'clientInfo' => ['name' => 'openui-judge-check', 'version' => '1.0'], 'capabilities' => ['extensions' => ['io.modelcontextprotocol/ui' => ['mimeTypes' => ['text/html;profile=mcp-app']]]]]);
$rpc('notifications/initialized', [], TRUE);
$tools = $rpc('tools/list')['tools'] ?? [];
$names = array_column($tools, 'name');
foreach (['openui_umami_catalog', 'openui_umami_open', 'openui_umami_render', 'openui_umami_generate'] as $name) {
  if (!in_array($name, $names, TRUE)) throw new RuntimeException('The expected MCP tool is unavailable: ' . $name);
}
$catalog = $rpc('tools/call', ['name' => 'openui_umami_catalog', 'arguments' => (object) []]);
$data = $catalog['structuredContent'] ?? [];
if (!empty($catalog['isError']) || count($data['recipes'] ?? []) < 2 || empty($data['openui']['example'])) throw new RuntimeException('The MCP content catalog did not return real recipes and native OpenUI syntax.');
$program = $data['openui']['example'];
$opened = $rpc('tools/call', ['name' => 'openui_umami_open', 'arguments' => ['program' => $program, 'question' => 'Show these existing recipes.']]);
$ui = $opened['_meta']['ui'] ?? [];
if (!empty($opened['isError']) || empty($ui['session_id']) || ($ui['agent_program'] ?? '') !== $program || !empty($ui['generation']['configured']) || !empty($ui['generation']['test_fixture'])) throw new RuntimeException('The key-free native MCP App could not open the supplied program.');
$tree = [['component' => 'openui_content:entity', 'props' => ['entity_type' => 'node', 'entity_id' => (string) $data['recipes'][0]['entity_id'], 'view_mode' => 'card'], 'slots' => (object) []]];
$rendered = $rpc('tools/call', ['name' => 'openui_umami_render', 'arguments' => ['operation' => 'preview', 'arguments' => ['session_id' => $ui['session_id'], 'composition' => $tree]]]);
$preview = $rendered['_meta']['ui'] ?? [];
if (!empty($rendered['isError']) || empty($preview['html']) || empty($preview['assets']) || empty($preview['navigation'])) throw new RuntimeException('A native recipe card, its assets and approved navigation did not render over MCP.');
$asset = $rpc('tools/call', ['name' => 'openui_umami_render', 'arguments' => ['operation' => 'asset', 'arguments' => ['session_id' => $ui['session_id'], 'asset_id' => array_key_first($preview['assets']), 'offset' => 0]]]);
if (!empty($asset['isError']) || !base64_decode($asset['_meta']['ui']['base64'] ?? '', TRUE)) throw new RuntimeException('The native preview asset could not be retrieved over MCP.');
$resource = $rpc('resources/read', ['uri' => 'ui://drupal/openui-umami']);
if (($resource['contents'][0]['mimeType'] ?? '') !== 'text/html;profile=mcp-app' || !str_contains($resource['contents'][0]['text'] ?? '', '<html')) throw new RuntimeException('The MCP App resource is unavailable.');
echo "PASS: authenticated /mcp initialization, four Umami tools, real recipe catalog, supplied OpenUI program, native card/assets/navigation and App resource; no model call.\n";
