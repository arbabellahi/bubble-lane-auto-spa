import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { checkCSRF, csrfToken, requireOwner, sameOrigin } from '../server/security.ts';
import { validateBooking } from '../server/bookings.ts';
import { imageInfo } from '../server/photos.ts';

// Vite's ?raw HTML import is the only browser build convention needed by app.ts.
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
const migrationRoot = new URL('../drizzle/', import.meta.url);
const schema = readdirSync(migrationRoot).filter(name => name.endsWith('.sql')).sort()
  .map(name => readFileSync(new URL(name, migrationRoot), 'utf8')).join('\n');

function fixture(t) {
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
      async run() { return runSync(); },
      runSync,
    };
  }
  const DB = {
    prepare: statement,
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        // A D1 batch is one transaction; do not yield halfway through it.
        const results = statements.map(item => item.runSync());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  const objects = new Map();
  const BUCKET = {
    async put(key, bytes) { objects.set(key, new Uint8Array(bytes)); return {}; },
    async delete(key) { objects.delete(key); },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? { body: bytes.slice(), size: bytes.length, httpEtag: '"fixture"' } : null;
    },
  };
  const env = {
    DB, BUCKET,
    ADMIN_OWNER_EMAIL: 'test@example.com',
    SESSION_SIGNING_KEY: 'test-only-signing-key-not-used-in-production-123456789',
    ASSETS: { fetch: async () => new Response('fixture asset') },
  };
  const pending = [];
  const ctx = { waitUntil: promise => pending.push(promise) };
  const drain = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  // Every test blocks unexpected outbound calls, including FormSubmit and push.
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected external network call in test'); });
  return { sqlite, env, ctx, drain, objects };
}

function request(path, { method = 'GET', data, body, owner = false, id = 'owner-stable-id', email = 'test@example.com', origin = ORIGIN, csrf, headers = {} } = {}) {
  const allHeaders = new Headers(headers);
  if (owner) {
    allHeaders.set('oai-authenticated-user-id', id);
    allHeaders.set('oai-authenticated-user-email', email);
  }
  if (method !== 'GET' && method !== 'HEAD') allHeaders.set('Origin', origin);
  if (csrf) allHeaders.set('X-CSRF-Token', csrf);
  if (data !== undefined) { allHeaders.set('Content-Type', 'application/json'); body = JSON.stringify(data); }
  return new Request(ORIGIN + path, { method, headers: allHeaders, body });
}

async function ownerSession(f) {
  const response = await handleRequest(request('/api/admin/session', { owner: true }), f.env, f.ctx);
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

function booking(overrides = {}) {
  return {
    request_reference: 'BL-TEST-12345678', honey: '', name: 'Test Customer', phone: '3125550199',
    email: 'customer@example.com', service: 'Gold', size: '499', window: 'morning',
    vehicle: 'Test vehicle', date: '', notes: '', ...overrides,
  };
}

test('verified custom-domain aliases work after dispatch normalization while foreign origins remain blocked', () => {
  for (const origin of ['https://bubblelaneautospa.com', 'https://www.bubblelaneautospa.com', 'https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site']) {
    assert.doesNotThrow(() => sameOrigin(request('/api/bookings', {method:'POST', origin})));
  }
  for (const origin of ['https://evil.example', 'https://attacker.bubblelaneautospa.com', 'https://www.bubblelaneautospa.com.evil.example']) {
    assert.throws(() => sameOrigin(request('/api/bookings', {method:'POST', origin})), error => error.status === 403);
  }
  assert.throws(() => sameOrigin(request('/api/bookings', {method:'POST', origin:'https://www.bubblelaneautospa.com', headers:{'Sec-Fetch-Site':'cross-site'}})), error => error.status === 403);
});

test('owner bootstrap requires configured identity, then pins the stable Sites user ID', async t => {
  const f = fixture(t);
  assert.equal((await handleRequest(request('/api/admin/bookings'), f.env, f.ctx)).status, 401);
  assert.equal((await handleRequest(request('/api/admin/session', { owner: true, email: 'stranger@example.com' }), f.env, f.ctx)).status, 403);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM owner').get().n, 0);
  await ownerSession(f);
  assert.equal(f.sqlite.prepare('SELECT user_id FROM owner').get().user_id, 'owner-stable-id');
  assert.equal((await handleRequest(request('/api/admin/session', { owner: true, id: 'different-id' }), f.env, f.ctx)).status, 403);
  assert.equal((await requireOwner(request('/admin/', { owner: true, email: 'changed-email@example.com' }), f.env)).id, 'owner-stable-id');
});

test('owner mutations enforce identity-bound CSRF and reject cross-origin requests', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const mutate = options => handleRequest(request('/api/admin/photos/reorder', {
    owner: true, method: 'POST', data: { ids: [] }, ...options,
  }), f.env, f.ctx);
  assert.equal((await mutate({})).status, 403);
  assert.equal((await mutate({ csrf, origin: 'https://evil.example' })).status, 403);
  assert.equal((await mutate({ csrf, headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  const foreignToken = await csrfToken('another-user-id', f.env);
  assert.equal((await mutate({ csrf: foreignToken })).status, 403);
  assert.equal((await mutate({ csrf })).status, 200);
  const expired = '1000000000.' + csrf.split('.')[1];
  await assert.rejects(checkCSRF(request('/api/admin/photos', { method: 'POST', csrf: expired }), 'owner-stable-id', f.env), error => error.status === 403);
});

test('server prices preserve Gold SUV, detail starting price and express size rules', () => {
  assert.equal(validateBooking(booking(), '2026-11-25').menuEstimate, '$54.98');
  assert.equal(validateBooking(booking({ service: 'Full Detail', size: '999' }), '2026-11-25').menuEstimate, 'From $249.99');
  assert.equal(validateBooking(booking({ service: 'Basic Express', size: '999' }), '2026-11-25').menuEstimate, '$9.99');
  assert.equal(validateBooking(booking({ service: 'Ultimate Express', size: '499' }), '2026-11-25').menuEstimate, '$19.99');
  assert.equal(validateBooking(booking({ service: 'Hand Wash' }), '2026-11-25').menuEstimate, 'Quote needed');
  assert.throws(() => validateBooking(booking({ service: '__proto__' }), '2026-11-25'));
});

test('blank coupon preserves existing booking values and shape exactly', () => {
  const expected = validateBooking(booking({ notes: 'Please call before arrival.' }), '2026-11-25');
  for (const coupon of ['', '   ']) {
    assert.deepEqual(validateBooking(booking({ notes: 'Please call before arrival.', coupon }), '2026-11-25'), expected);
  }
  assert.equal(expected.menuEstimate, '$54.98');
  assert.equal(expected.notes, 'Please call before arrival.');
  assert.equal(Object.hasOwn(expected, 'coupon'), false);
});

test('BUBBLE20 uses authoritative package prices and size supplements with cent rounding', () => {
  const cases = [
    ['Silver', '0', '$34.99', '$7.00', '$27.99'],
    ['Silver', '499', '$39.98', '$8.00', '$31.98'],
    ['Silver', '999', '$44.98', '$9.00', '$35.98'],
    ['Gold', '0', '$49.99', '$10.00', '$39.99'],
    ['Gold', '499', '$54.98', '$11.00', '$43.98'],
    ['Gold', '999', '$59.98', '$12.00', '$47.98'],
    ['Diamond', '0', '$69.99', '$14.00', '$55.99'],
    ['Diamond', '499', '$74.98', '$15.00', '$59.98'],
    ['Diamond', '999', '$79.98', '$16.00', '$63.98'],
  ];
  for (const [service, size, regular, discount, final] of cases) {
    const result = validateBooking(booking({ service, size, coupon: '  bubble20  ', notes: 'Clean the mats.',
      price: 1, discount: 999999, menu_estimate: '$0.01' }), '2026-11-25');
    assert.equal(result.menuEstimate, `${final} with BUBBLE20 (regular ${regular}; save ${discount})`);
    assert.ok(result.notes.startsWith('Clean the mats.\n\nBUBBLE20 first-visit 20% offer'));
    assert.ok(result.notes.includes(`regular ${regular}; discount ${discount}; estimated total ${final}`));
    assert.match(result.notes, /excludes add-ons/);
    assert.match(result.notes, /Staff confirms first-visit eligibility at check-in at the spa/);
  }
});

test('unknown or ineligible coupons fail clearly before any booking is saved', async t => {
  const f = fixture(t);
  for (const coupon of ['FREE100', 'BUBBLE20\nFREE100', 20, null, {}]) {
    assert.throws(() => validateBooking(booking({ coupon }), '2026-11-25'), error => error.status === 400 && /coupon/i.test(error.message));
  }
  for (const service of ['Basic Express', 'Ultimate Express', 'Full Detail', 'Hand Wash', 'Monthly passes', 'Dealer / fleet care', 'Not sure yet']) {
    const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking({ service, coupon: 'BUBBLE20' }) }), f.env, f.ctx);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /only to first-visit Silver, Gold or Diamond/);
  }
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 0);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n, 0);
});

test('coupon estimate and eligibility notes reach durable inbox and notification once', async t => {
  const f = fixture(t);
  let notifications = 0;
  let notified;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    // The booking must already exist before any external notification is attempted.
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
    notified = JSON.parse(options.body); notifications++;
    return Response.json({ success: 'true', message: 'The form was submitted successfully.' });
  });
  const data = booking({ coupon: 'bubble20', notes: 'First visit with my SUV.' });
  const submit = payload => handleRequest(request('/api/bookings', { method: 'POST', data: payload }), f.env, f.ctx);
  assert.equal((await submit(data)).status, 201);
  await f.drain();
  const saved = f.sqlite.prepare('SELECT menu_estimate, notes FROM bookings').get();
  assert.equal(saved.menu_estimate, '$43.98 with BUBBLE20 (regular $54.98; save $11.00)');
  assert.match(saved.notes, /^First visit with my SUV\.\n\nBUBBLE20/);
  assert.match(saved.notes, /first-visit eligibility at check-in/);
  assert.equal(notified.menu_estimate, saved.menu_estimate);
  assert.equal(notified.notes, saved.notes);
  await ownerSession(f);
  const inbox = await (await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx)).json();
  assert.equal(inbox.bookings[0].menuEstimate, saved.menu_estimate);
  assert.equal(inbox.bookings[0].notes, saved.notes);
  assert.equal((await submit({ ...data, coupon: ' BUBBLE20 ' })).status, 200);
  assert.equal((await submit({ ...data, coupon: '' })).status, 409);
  await f.drain();
  assert.equal(notifications, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
});

test('Tuesday, past, invalid-calendar and excessive-future dates are rejected', () => {
  for (const date of ['2026-12-01', '2026-11-23', '2027-02-30', '2028-01-01']) {
    assert.throws(() => validateBooking(booking({ date }), '2026-11-25'), error => error.status === 400);
  }
  assert.equal(validateBooking(booking({ date: '2026-11-25' }), '2026-11-25').preferredDate, '2026-11-25');
});

test('concurrent duplicate submissions save once and notify once; changed retries conflict', async t => {
  const f = fixture(t);
  let notifications = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    assert.equal(options.headers.Referer, ORIGIN + '/');
    assert.equal(options.headers.Origin, ORIGIN);
    assert.equal(JSON.parse(options.body).menu_estimate, '$54.98');
    notifications++;
    return Response.json({ success: 'true', message: 'The form was submitted successfully.' });
  });
  const submit = data => handleRequest(request('/api/bookings', { method: 'POST', data }), f.env, f.ctx);
  const responses = await Promise.all([submit(booking()), submit(booking())]);
  for (const response of responses) assert.ok([200, 201].includes(response.status));
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
  assert.equal(notifications, 1);
  assert.equal((await submit(booking())).status, 200);
  assert.equal((await submit(booking({ service: 'Diamond' }))).status, 409);
  assert.equal(notifications, 1);
  assert.equal(f.sqlite.prepare('SELECT email_status FROM bookings').get().email_status, 'accepted');
  assert.equal((await handleRequest(request('/api/bookings', { method: 'POST', data: booking(), origin: 'https://evil.example' }), f.env, f.ctx)).status, 403);
});

test('a failed notification retains the booking and exposes failure to the owner', async t => {
  const f = fixture(t);
  const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking() }), f.env, f.ctx);
  assert.equal(response.status, 201);
  await f.drain();
  const row = f.sqlite.prepare('SELECT email_status, push_status FROM bookings').get();
  assert.equal(row.email_status, 'failed');
  assert.equal(row.push_status, 'not_enabled');
  const inbox = await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx);
  assert.equal(inbox.status, 200);
  assert.match((await inbox.json()).bookings[0].notificationStatus, /Email needs attention/);
});

test('real JPEG uploads work, hidden uploads stay private, last visible photo remains protected', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const image = readFileSync(new URL('../site/assets/front-after.jpg', import.meta.url));
  const info = imageInfo(image);
  assert.equal(info.type, 'image/jpeg');
  assert.ok(info.width > 0 && info.height > 0);
  const form = new FormData();
  form.set('image', new Blob([image], { type: 'image/jpeg' }), 'customer-photo.jpg');
  form.set('caption', 'Our detailed interior');
  form.set('alt', 'A clean vehicle interior');
  const upload = await handleRequest(request('/api/admin/photos', { method: 'POST', owner: true, csrf, body: form }), f.env, f.ctx);
  assert.equal(upload.status, 201);
  const { photo } = await upload.json();
  assert.equal(photo.width, info.width);
  assert.equal(f.objects.size, 1);
  const change = (id, method, data) => handleRequest(request('/api/admin/photos/' + id, { method, data, owner: true, csrf }), f.env, f.ctx);
  assert.equal((await change(photo.id, 'PATCH', { published: false })).status, 200);
  const publicList = await (await handleRequest(request('/api/hero-photos'), f.env, f.ctx)).json();
  assert.equal(publicList.photos.some(item => item.id === photo.id), false);
  assert.equal((await handleRequest(request('/media/' + photo.id), f.env, f.ctx)).status, 404);
  assert.equal((await handleRequest(request('/media/' + photo.id, { owner: true }), f.env, f.ctx)).status, 200);
  assert.equal((await change('original-front-after', 'PATCH', { published: false })).status, 200);
  assert.equal((await change('original-rear-after', 'PATCH', { published: false })).status, 400);
  assert.equal((await change('original-rear-after', 'DELETE')).status, 400);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE published = 1').get().n, 1);
});

test('SVG disguised as an image is rejected without storing a new object', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  assert.throws(() => imageInfo(svg));
  const form = new FormData();
  form.set('image', new Blob([svg], { type: 'image/jpeg' }), 'fake.jpg');
  form.set('caption', 'Fake image');
  const response = await handleRequest(request('/api/admin/photos', { method: 'POST', owner: true, csrf, body: form }), f.env, f.ctx);
  assert.equal(response.status, 400);
  assert.equal(f.objects.size, 0);
});

test('rejects a 24-byte PNG prefix that declares dimensions but has no complete image data', () => {
  const prefix = Buffer.alloc(24);
  prefix.set([137, 80, 78, 71, 13, 10, 26, 10]);
  prefix.write('IHDR', 12);
  prefix.writeUInt32BE(100, 16);
  prefix.writeUInt32BE(100, 20);
  assert.throws(() => imageInfo(prefix), error => error.status === 400);
});

const queueImage = readFileSync(new URL('../site/assets/front-after.jpg', import.meta.url));
const secondQueueImage = readFileSync(new URL('../site/assets/rear-after.jpg', import.meta.url));

function uploadQueuePhoto(f, csrf, uploadId, image = queueImage) {
  const form = new FormData();
  form.set('image', new Blob([image], { type: 'image/jpeg' }), 'queue-photo.jpg');
  form.set('caption', 'A detailed customer car');
  form.set('alt', 'A freshly detailed vehicle interior');
  form.set('upload_id', uploadId);
  return handleRequest(request('/api/admin/photos', {
    method: 'POST', owner: true, csrf, body: form,
  }), f.env, f.ctx);
}

test('upload ID sequential retries reuse one photo row and one R2 object', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const id = '11111111-1111-4111-8111-111111111111';
  const first = await uploadQueuePhoto(f, csrf, id);
  assert.equal(first.status, 201);
  assert.equal((await first.json()).photo.id, id);
  const retry = await uploadQueuePhoto(f, csrf, id);
  assert.equal(retry.status, 200);
  const result = await retry.json();
  assert.equal(result.reused, true);
  assert.equal(result.photo.id, id);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE object_key IS NOT NULL').get().n, 1);
  assert.equal(f.objects.size, 1);
  assert.deepEqual(Buffer.from([...f.objects.values()][0]), queueImage);
});

test('upload ID concurrent retries converge on one photo row and one R2 object', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const id = '22222222-2222-4222-8222-222222222222';
  const originalPut = f.env.BUCKET.put;
  let puts = 0;
  let release;
  const bothWritten = new Promise(resolve => { release = resolve; });
  f.env.BUCKET.put = async (...args) => {
    const result = await originalPut(...args);
    if (++puts === 2) release();
    // Both requests observe no existing row and write before either can insert.
    await bothWritten;
    return result;
  };
  const responses = await Promise.all([
    uploadQueuePhoto(f, csrf, id),
    uploadQueuePhoto(f, csrf, id),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 201]);
  const results = await Promise.all(responses.map(response => response.json()));
  assert.equal(results.filter(result => result.reused).length, 1);
  assert.ok(results.every(result => result.photo.id === id));
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE object_key IS NOT NULL').get().n, 1);
  assert.equal(f.objects.size, 1);
  assert.deepEqual(Buffer.from([...f.objects.values()][0]), queueImage);
});

test('upload ID cannot replace an existing photo with different valid image bytes', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const id = '33333333-3333-4333-8333-333333333333';
  assert.equal(imageInfo(secondQueueImage).type, 'image/jpeg');
  assert.notDeepEqual(queueImage, secondQueueImage);
  assert.equal((await uploadQueuePhoto(f, csrf, id)).status, 201);
  const before = { ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(id) };
  const replacement = await uploadQueuePhoto(f, csrf, id, secondQueueImage);
  assert.equal(replacement.status, 409);
  assert.deepEqual({ ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(id) }, before);
  assert.equal(f.objects.size, 1);
  assert.deepEqual(Buffer.from(f.objects.get(before.object_key)), queueImage);
});

test('distinct upload queue IDs save both selected photos', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const ids = ['44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555'];
  const responses = await Promise.all([
    uploadQueuePhoto(f, csrf, ids[0], queueImage),
    uploadQueuePhoto(f, csrf, ids[1], secondQueueImage),
  ]);
  assert.deepEqual(responses.map(response => response.status), [201, 201]);
  const results = await Promise.all(responses.map(response => response.json()));
  assert.deepEqual(results.map(result => result.photo.id).sort(), [...ids].sort());
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE object_key IS NOT NULL').get().n, 2);
  assert.equal(f.objects.size, 2);
  for (const [index, id] of ids.entries()) {
    const row = f.sqlite.prepare('SELECT object_key FROM photos WHERE id = ?').get(id);
    assert.deepEqual(Buffer.from(f.objects.get(row.object_key)), index === 0 ? queueImage : secondQueueImage);
  }
});

function captionPhotoForm(caption, alt) {
  const form = new FormData();
  form.set('image', new Blob([queueImage], { type: 'image/jpeg' }), 'caption-regression.jpg');
  form.set('caption', caption);
  if (alt !== undefined) form.set('alt', alt);
  return form;
}

async function publicCaptionPhoto(f, id) {
  const response = await handleRequest(request('/api/hero-photos'), f.env, f.ctx);
  assert.equal(response.status, 200);
  return (await response.json()).photos.find(photo => photo.id === id);
}

test('long multiline photo captions and descriptions survive upload, edit and public catalog reads', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const caption = ('Customer truck — Diamond detail\nFull caption with owner-entered line breaks. ').repeat(20).slice(0, 999) + '.';
  const alt = ('Exterior and interior service\nAll details should stay visible beneath this photo. ').repeat(20).slice(0, 999) + '.';
  assert.equal(caption.length, 1000);
  assert.equal(alt.length, 1000);
  const upload = await handleRequest(request('/api/admin/photos', {
    method: 'POST', owner: true, csrf, body: captionPhotoForm(caption, alt),
  }), f.env, f.ctx);
  assert.equal(upload.status, 201);
  const { photo } = await upload.json();
  assert.equal(photo.caption, caption);
  assert.equal(photo.alt, alt);
  const published = await publicCaptionPhoto(f, photo.id);
  assert.equal(published.caption, caption);
  assert.equal(published.alt, alt);

  const edited = {
    caption: ('Updated customer caption\nStill complete after saving from the photo editor. ').repeat(16).slice(0, 989) + '.',
    alt: ('Updated service description\nIncludes the final sentence beyond the old short limit. ').repeat(14).slice(0, 979) + '.',
  };
  const update = await handleRequest(request('/api/admin/photos/' + photo.id, {
    method: 'PATCH', owner: true, csrf,
    data: { caption: edited.caption.replaceAll('\n', '\r\n'), alt: edited.alt.replaceAll('\n', '\r\n') },
  }), f.env, f.ctx);
  assert.equal(update.status, 200);
  const editedPublic = await publicCaptionPhoto(f, photo.id);
  assert.equal(editedPublic.caption, edited.caption);
  assert.equal(editedPublic.alt, edited.alt);
  assert.equal(f.objects.size, 1, 'Editing text must not replace or duplicate the photo.');
  assert.deepEqual(Buffer.from([...f.objects.values()][0]), queueImage);
});

test('long manual photo captions upload when the optional description is blank or omitted', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const caption = ('Full customer caption\nA long caption should not fail because its description is empty. ').repeat(8).trim();
  assert.ok(caption.length > 180 && caption.length <= 1000);
  for (const alt of ['', undefined]) {
    const upload = await handleRequest(request('/api/admin/photos', {
      method: 'POST', owner: true, csrf, body: captionPhotoForm(caption, alt),
    }), f.env, f.ctx);
    assert.equal(upload.status, 201);
    const { photo } = await upload.json();
    assert.equal(photo.caption, caption);
    assert.equal(photo.alt, caption);
    const published = await publicCaptionPhoto(f, photo.id);
    assert.equal(published.caption, caption);
    assert.equal(published.alt, caption);
    const editedCaption = 'Updated\n' + caption;
    const update = await handleRequest(request('/api/admin/photos/' + photo.id, {
      method: 'PATCH', owner: true, csrf, data: { caption: editedCaption, alt: '' },
    }), f.env, f.ctx);
    assert.equal(update.status, 200);
    const editedPublic = await publicCaptionPhoto(f, photo.id);
    assert.equal(editedPublic.caption, editedCaption);
    assert.equal(editedPublic.alt, editedCaption);
  }
});

test('overlong photo captions and descriptions are rejected without creating or changing photos', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const existing = await uploadQueuePhoto(f, csrf, '66666666-6666-4666-8666-666666666666');
  assert.equal(existing.status, 201);
  const { photo } = await existing.json();
  const before = { ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(photo.id) };
  const originalCount = f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get().n;
  const tooLong = 'x'.repeat(1001);
  for (const data of [{ caption: tooLong, alt: 'Short description' }, { caption: 'Short caption', alt: tooLong }]) {
    const upload = await handleRequest(request('/api/admin/photos', {
      method: 'POST', owner: true, csrf, body: captionPhotoForm(data.caption, data.alt),
    }), f.env, f.ctx);
    assert.equal(upload.status, 400);
    const update = await handleRequest(request('/api/admin/photos/' + photo.id, {
      method: 'PATCH', owner: true, csrf, data,
    }), f.env, f.ctx);
    assert.equal(update.status, 400);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get().n, originalCount);
    assert.deepEqual({ ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(photo.id) }, before);
    assert.equal(f.objects.size, 1);
    assert.deepEqual(Buffer.from(f.objects.get(before.object_key)), queueImage);
  }
});
