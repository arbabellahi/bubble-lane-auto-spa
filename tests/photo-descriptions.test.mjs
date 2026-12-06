import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';

const rawHook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('?raw')) return { url: new URL(specifier, context.parentURL).href, shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?raw')) {
      const file = new URL(url); file.search = '';
      return { format: 'module', source: `export default ${JSON.stringify(readFileSync(file, 'utf8'))}`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
const { handleRequest } = await import('../server/app.ts');
rawHook.deregister();

const ORIGIN = 'https://bubblelaneautospa.com';
const PATH = '/api/admin/photos/describe';
const API_KEY = 'test-only-openai-key-never-used-in-production';
const image = readFileSync(new URL('../site/assets/front-after.jpg', import.meta.url));
const secondImage = readFileSync(new URL('../site/assets/rear-after.jpg', import.meta.url));
const draft = { caption: 'Front seats and dashboard', alt: 'A vehicle’s front seats, dashboard and center console viewed through an open door.' };
const migrationRoot = new URL('../drizzle/', import.meta.url);
const schema = readdirSync(migrationRoot).filter(name => name.endsWith('.sql')).sort()
  .map(name => readFileSync(new URL(name, migrationRoot), 'utf8')).join('\n');

function fixture(t, configured = true) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  t.after(() => sqlite.close());
  function statement(sql, bindings = []) {
    const runSync = () => {
      const result = sqlite.prepare(sql).run(...bindings);
      return { success: true, meta: { changes: Number(result.changes) } };
    };
    return {
      bind(...values) { return statement(sql, values); },
      async first(column) {
        const row = sqlite.prepare(sql).get(...bindings);
        return row ? (column ? row[column] : { ...row }) : null;
      },
      async all() { return { results: sqlite.prepare(sql).all(...bindings).map(row => ({ ...row })), success: true }; },
      async run() { return runSync(); }, runSync,
    };
  }
  const DB = {
    prepare: statement,
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        const results = statements.map(item => item.runSync());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  const objects = new Map();
  const env = {
    DB,
    BUCKET: {
      async put(key, bytes) { objects.set(key, new Uint8Array(bytes)); return {}; },
      async delete(key) { objects.delete(key); },
      async get(key) {
        const bytes = objects.get(key);
        return bytes ? { body: bytes.slice(), size: bytes.length, httpEtag: '"fixture"' } : null;
      },
    },
    ADMIN_OWNER_EMAIL: 'test@example.com',
    SESSION_SIGNING_KEY: 'test-only-signing-key-not-used-in-production-123456789',
    ASSETS: { fetch: async () => new Response('fixture asset') },
    ...(configured ? { OPENAI_API_KEY: API_KEY } : {}),
  };
  const ctx = { waitUntil: () => { throw new Error('Caption drafts must not dispatch notifications'); } };
  const outbound = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected external network call in test'); });
  return { sqlite, env, ctx, objects, outbound };
}

function request(path, { method = 'GET', body, owner = true, csrf, origin = ORIGIN, headers = {} } = {}) {
  const allHeaders = new Headers(headers);
  if (owner) {
    allHeaders.set('oai-authenticated-user-id', 'owner-stable-id');
    allHeaders.set('oai-authenticated-user-email', 'test@example.com');
  }
  if (method !== 'GET' && method !== 'HEAD') allHeaders.set('Origin', origin);
  if (csrf) allHeaders.set('X-CSRF-Token', csrf);
  return new Request(ORIGIN + path, { method, headers: allHeaders, body });
}

async function session(f) {
  const response = await handleRequest(request('/api/admin/session'), f.env, f.ctx);
  assert.equal(response.status, 200);
  return await response.json();
}

function photoForm(bytes = image, id = '11111111-1111-4111-8111-111111111111') {
  const form = new FormData();
  form.set('image', new Blob([bytes], { type: 'image/jpeg' }), 'private-customer-photo.jpg');
  form.set('draft_id', id);
  return form;
}

function describe(f, csrf, options = {}) {
  return handleRequest(request(PATH, { method: 'POST', csrf, body: photoForm(), ...options }), f.env, f.ctx);
}

function modelResult(value = draft, extra = {}) {
  return Response.json({
    status: 'completed',
    output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: JSON.stringify(value) }] }],
    ...extra,
  });
}

test('caption setup state never reveals the runtime key and leaves manual photo uploading available', async t => {
  const f = fixture(t, false);
  const disabled = await session(f);
  assert.equal(disabled.descriptions.configured, false);
  const unavailable = await describe(f, disabled.csrfToken);
  assert.equal(unavailable.status, 503);
  const error = await unavailable.json();
  assert.equal(typeof error.error, 'string');
  assert.equal('caption' in error, false);
  assert.equal(f.outbound.mock.callCount(), 0);

  const form = photoForm();
  form.set('caption', 'Detailed at Bubble Lane Auto Spa');
  form.set('alt', 'A vehicle interior');
  form.set('upload_id', '11111111-1111-4111-8111-111111111111');
  const upload = await handleRequest(request('/api/admin/photos', {
    method: 'POST', csrf: disabled.csrfToken, body: form,
  }), f.env, f.ctx);
  assert.equal(upload.status, 201);
  assert.equal(f.objects.size, 1);

  f.env.OPENAI_API_KEY = API_KEY;
  const enabled = await session(f);
  assert.equal(enabled.descriptions.configured, true);
  assert.equal(JSON.stringify(enabled).includes(API_KEY), false);
});

test('caption generation requires owner identity, same origin and an owner CSRF token before any API call', async t => {
  const f = fixture(t);
  const { csrfToken } = await session(f);
  assert.equal((await describe(f, csrfToken, { owner: false })).status, 401);
  assert.equal((await describe(f, undefined)).status, 403);
  assert.equal((await describe(f, csrfToken, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await describe(f, csrfToken, { headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  assert.equal(f.outbound.mock.callCount(), 0);
  assert.equal(f.objects.size, 0);
});

test('caption input rejects disguised, incomplete, oversized and unbounded requests before calling the model', async t => {
  const f = fixture(t);
  const { csrfToken } = await session(f);
  const cases = [
    photoForm(Buffer.from('<svg><script>steal()</script></svg>')),
    photoForm(image.subarray(0, 64)),
    photoForm(new Uint8Array(2 * 1024 * 1024 + 1)),
    photoForm(image, 'not-a-queue-id'),
  ];
  for (const body of cases) {
    const response = await describe(f, csrfToken, { body });
    assert.ok([400, 413, 415].includes(response.status), `invalid photo returned ${response.status}`);
  }
  const json = await describe(f, csrfToken, { body: '{}', headers: { 'Content-Type': 'application/json' } });
  assert.equal(json.status, 415);
  assert.equal(f.outbound.mock.callCount(), 0);
});

test('descriptions use a private image request and return text without publishing or storing the photo', async t => {
  const f = fixture(t);
  const { csrfToken } = await session(f);
  const before = await (await handleRequest(request('/api/hero-photos', { owner: false }), f.env, f.ctx)).json();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses');
    assert.equal(options.method, 'POST');
    assert.equal(options.redirect, 'manual');
    assert.equal(new Headers(options.headers).get('Authorization'), `Bearer ${API_KEY}`);
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'gpt-6-luna');
    assert.equal(body.store, false);
    assert.equal(body.reasoning.effort, 'none');
    assert.ok(body.max_output_tokens > 0 && body.max_output_tokens <= 500);
    assert.equal(body.text.format.type, 'json_schema');
    assert.equal(body.text.format.strict, true);
    assert.deepEqual([...body.text.format.schema.required].sort(), ['alt', 'caption']);
    const picture = body.input.flatMap(item => Array.isArray(item.content) ? item.content : [])
      .find(item => item.type === 'input_image');
    assert.ok(picture.image_url.startsWith('data:image/jpeg;base64,'));
    assert.deepEqual(Buffer.from(picture.image_url.split(',')[1], 'base64'), image);
    assert.equal(JSON.stringify(body).includes('private-customer-photo.jpg'), false);
    return modelResult();
  });
  const response = await describe(f, csrfToken);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  const result = await response.json();
  assert.equal(result.caption, draft.caption);
  assert.equal(result.alt, draft.alt);
  assert.equal(JSON.stringify(result).includes(API_KEY), false);
  assert.equal(f.objects.size, 0);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get().n, 0);
  const after = await (await handleRequest(request('/api/hero-photos', { owner: false }), f.env, f.ctx)).json();
  assert.deepEqual(after, before);
});

test('matching images reuse completed descriptions without additional paid calls, even with another queue ID', async t => {
  const f = fixture(t);
  const { csrfToken } = await session(f);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return modelResult(); });
  const first = await describe(f, csrfToken);
  assert.equal(first.status, 200);
  const second = await describe(f, csrfToken, { body: photoForm(image, '22222222-2222-4222-8222-222222222222') });
  assert.equal(second.status, 200);
  assert.equal((await second.json()).reused, true);
  assert.equal(calls, 1);
  const different = await describe(f, csrfToken, { body: photoForm(secondImage, '33333333-3333-4333-8333-333333333333') });
  assert.equal(different.status, 200);
  assert.equal(calls, 2);
});

test('concurrent identical caption requests claim one model call, then reuse its completed result', { timeout: 5000 }, async t => {
  const f = fixture(t);
  const { csrfToken } = await session(f);
  let signalStarted, release;
  const started = new Promise(resolve => { signalStarted = resolve; });
  const pending = new Promise(resolve => { release = resolve; });
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    calls++; signalStarted(); await pending; return modelResult();
  });
  const first = describe(f, csrfToken);
  try {
    await Promise.race([started, first.then(response => {
      throw new Error(`First caption request finished before provider call: ${response.status}`);
    })]);
    const concurrent = await describe(f, csrfToken);
    assert.equal(concurrent.status, 409);
    assert.equal(calls, 1);
  } finally { release(); }
  assert.equal((await first).status, 200);
  const retry = await describe(f, csrfToken);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).reused, true);
  assert.equal(calls, 1);
});

test('refused, incomplete and invalid model output never becomes an automatic caption', async t => {
  const cases = [
    ['refusal', () => modelResult(draft, { output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'Unable to describe this image' }] }] })],
    ['incomplete', () => modelResult(draft, { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } })],
    ['invalid JSON', () => modelResult(draft, { output: [{ type: 'message', content: [{ type: 'output_text', text: 'not JSON' }] }] })],
    ['missing field', () => modelResult({ caption: 'A car' })],
    ['caption too long', () => modelResult({ caption: 'x'.repeat(161), alt: 'A car' })],
    ['alt too long', () => modelResult({ caption: 'A car', alt: 'x'.repeat(181) })],
  ];
  for (const [name, result] of cases) await t.test(name, async t => {
    const f = fixture(t);
    const { csrfToken } = await session(f);
    t.mock.method(globalThis, 'fetch', async () => result());
    const response = await describe(f, csrfToken);
    assert.ok([400, 422, 502, 503].includes(response.status), `${name} returned ${response.status}`);
    const body = await response.json();
    assert.equal(typeof body.error, 'string');
    assert.equal('caption' in body, false);
    assert.equal('alt' in body, false);
    assert.equal(f.objects.size, 0);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get().n, 0);
  });
});

test('provider failures do not expose API secrets and a later explicit retry can succeed', async t => {
  const f = fixture(t);
  const { csrfToken } = await session(f);
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    if (++calls === 1) return Response.json({ error: { message: `Provider echoed ${API_KEY}`, code: 'insufficient_quota' } }, { status: 429 });
    return modelResult();
  });
  const failure = await describe(f, csrfToken);
  assert.ok([429, 502, 503].includes(failure.status));
  const error = await failure.json();
  assert.equal(typeof error.error, 'string');
  assert.equal(JSON.stringify(error).includes(API_KEY), false);
  assert.equal('caption' in error, false);
  const retry = await describe(f, csrfToken);
  assert.equal(retry.status, 200);
  assert.equal((await retry.json()).caption, draft.caption);
  assert.equal(calls, 2);
});
