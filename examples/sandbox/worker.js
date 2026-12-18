import { PHP, loadPHPRuntime } from '@php-wasm/universal';
import * as loader from './php_8_4.js';

function progress(text) {
  self.postMessage({ progress: text });
}

let bytes = 0, shown = 0;

// Explicit gzip decoding also works on hosts that serve these as binary data.
async function unpack(file) {
  const response = await fetch(new URL(file, import.meta.url), { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error('Unable to load the sandbox files.');
  const count = new TransformStream({
    transform(chunk, controller) {
      bytes += chunk.byteLength;
      const mb = Math.floor(bytes / 1000000);
      if (mb > shown) {
        shown = mb;
        progress('Loading PHP and Drupal · ' + mb + ' MB');
      }
      controller.enqueue(chunk);
    },
  });
  const stream = response.body.pipeThrough(count).pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function start() {
  progress('Loading PHP and the Umami recipes…');
  const [runtime, archive] = await Promise.all([
    unpack('./php.bin').then(wasmBinary => loadPHPRuntime(loader, { wasmBinary })),
    unpack('./umami.bin'),
  ]);
  progress('Opening your private copy of Drupal…');
  const php = new PHP(runtime);
  php.writeFile('/tmp/site.zip', archive);
  const extracted = await php.run({ code: `<?php
    $zip = new ZipArchive();
    if ($zip->open('/tmp/site.zip') !== TRUE || !$zip->extractTo('/site')) {
      throw new Exception('Cannot unpack the Drupal site.');
    }
    $zip->close();
    unlink('/tmp/site.zip');
    file_put_contents('/tmp/salt', bin2hex(random_bytes(32)));
    echo 'ok';` });
  if (extracted.text !== 'ok') throw new Error(extracted.errors || extracted.text.slice(0, 300));
  progress('Reading the recipe catalog…');
  return php;
}

let engine;
self.onmessage = async ({ data: { id, call } }) => {
  try {
    engine ??= start();
    const php = await engine;
    const response = await php.run({
      scriptPath: '/site/web/sandbox.php',
      method: 'POST',
      headers: { host: 'localhost', 'content-type': 'application/json' },
      body: new TextEncoder().encode(JSON.stringify(call)),
    });
    if (!response.text.startsWith('{')) throw new Error(response.errors || response.text.slice(0, 1300));
    self.postMessage({ id, result: JSON.parse(response.text) });
  } catch (error) {
    console.error('Drupal sandbox', error, error.response?.errors, error.response?.text?.slice(0, 1000));
    self.postMessage({ id, error: 'Drupal could not complete this request.' });
  }
};
