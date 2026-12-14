const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_BODY_BYTES = 131072;

export class RequestError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

/** This example intentionally has one local operator, not a shared login. */
export function assertLocalRequest(request) {
  const url = new URL(request.url);
  const host = request.headers.get('host');
  // Next can normalize Request.url to localhost while the browser used
  // 127.0.0.1. Validate the public Host before using it for the origin check.
  const publicUrl = new URL(`${url.protocol}//${host || url.host}`);
  if (!LOOPBACK.has(url.hostname) || !LOOPBACK.has(publicUrl.hostname) || publicUrl.username || publicUrl.password || publicUrl.pathname !== '/' || publicUrl.search || publicUrl.hash) {
    throw new RequestError('This example accepts local requests only.', 403);
  }
  const origin = request.headers.get('origin');
  if ((origin && origin !== publicUrl.origin) || request.headers.get('sec-fetch-site') === 'cross-site') {
    throw new RequestError('Cross-origin requests are not allowed.', 403);
  }
}

export async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') throw new RequestError('Use application/json.', 415);
  if (Number(request.headers.get('content-length')) > maxBytes) throw new RequestError('Request is too large.', 413);
  if (!request.body) throw new RequestError('A JSON body is required.');
  const reader = request.body.getReader(), chunks = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) { await reader.cancel(); throw new RequestError('Request is too large.', 413); }
      chunks.push(value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body));
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError('A valid UTF-8 JSON body is required.');
  } finally { reader.releaseLock(); }
}

const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const boundedString = (value, limit) => typeof value === 'string' && value.length > 0 && value.length <= limit;

/** Only the three read-only renderer operations cross this fixed proxy. */
export function validateOperation(body) {
  if (!record(body) || Object.keys(body).some((key) => !['operation', 'arguments'].includes(key))) throw new RequestError('Invalid renderer request.');
  const args = body.arguments ?? {};
  if (!record(args)) throw new RequestError('Arguments must be an object.');
  const operations = { start: ['theme'], preview: ['session_id', 'composition'], asset: ['session_id', 'asset_id', 'offset'] };
  if (typeof body.operation !== 'string' || !Object.hasOwn(operations, body.operation)) throw new RequestError('Unsupported renderer operation.');
  const allowed = operations[body.operation];
  if (Object.keys(args).some((key) => !allowed.includes(key))) throw new RequestError('Unsupported renderer arguments.');
  if (body.operation === 'start') {
    if (args.theme !== undefined && (typeof args.theme !== 'string' || !/^[a-z0-9_]{0,80}$/.test(args.theme))) throw new RequestError('Invalid theme.');
  } else {
    if (!boundedString(args.session_id, 200)) throw new RequestError('A preview session is required.');
    if (body.operation === 'preview') {
      if (!Array.isArray(args.composition) || Buffer.byteLength(JSON.stringify(args.composition)) > MAX_BODY_BYTES) throw new RequestError('Invalid composition.');
    } else if (!boundedString(args.asset_id, 200) || !Number.isSafeInteger(args.offset) || args.offset < 0) throw new RequestError('Invalid asset request.');
  }
  return { operation: body.operation, arguments: args };
}

export function drupalConnection(env = process.env) {
  if (!env.DRUPAL_BASE_URL || !env.DRUPAL_USERNAME || !env.DRUPAL_PASSWORD) throw new RequestError('Set DRUPAL_BASE_URL, DRUPAL_USERNAME and DRUPAL_PASSWORD in .env.local.', 503);
  let base;
  try { base = new URL(env.DRUPAL_BASE_URL); } catch { throw new RequestError('DRUPAL_BASE_URL is invalid.', 503); }
  if (base.username || base.password || base.search || base.hash || !['http:', 'https:'].includes(base.protocol) || (base.protocol === 'http:' && !LOOPBACK.has(base.hostname))) {
    throw new RequestError('Drupal must use HTTPS or a loopback HTTP address, without URL credentials.', 503);
  }
  if (env.DRUPAL_USERNAME.includes(':')) throw new RequestError('The Drupal username cannot contain a colon.', 503);
  return {
    endpoint: new URL(`${base.pathname.replace(/\/$/, '')}/openui/render`, base),
    authorization: `Basic ${Buffer.from(`${env.DRUPAL_USERNAME}:${env.DRUPAL_PASSWORD}`).toString('base64')}`,
  };
}

/** @param {unknown} body @param {{signal?: AbortSignal, fetchImpl?: typeof fetch, env?: Record<string, string | undefined>}} options */
export async function callDrupal(body, { signal, fetchImpl = fetch, env = process.env } = {}) {
  const request = validateOperation(body);
  const { endpoint, authorization } = drupalConnection(env);
  const response = await fetchImpl(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: authorization },
    body: JSON.stringify(request), redirect: 'error', cache: 'no-store', signal,
  });
  if (!response.ok) throw new RequestError(`Drupal rejected the ${request.operation} request (${response.status}). Check the account permission and module configuration.`, 502);
  const result = await response.json();
  if (!record(result)) throw new RequestError('Drupal returned an invalid response.', 502);
  return result;
}

export function errorResponse(error) {
  const known = error instanceof RequestError;
  return Response.json({ error: known ? error.message : 'The local renderer request failed.' }, {
    status: known ? error.status : 502, headers: { 'Cache-Control': 'no-store' },
  });
}
