import assert from 'node:assert/strict';
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {
  isPushConfigured,
  normalizePushSubscription,
  sendOwnerPush,
} from '../server/push.ts';

// No request in this suite reaches a real push service or subscriber.
async function createFixture() {
  const vapid = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign', 'verify'],
  );
  const publicKey = Buffer.from(await crypto.subtle.exportKey('raw', vapid.publicKey));
  const privateJwk = await crypto.subtle.exportKey('jwk', vapid.privateKey);
  const receiver = createECDH('prime256v1');
  receiver.generateKeys();
  const auth = randomBytes(16);
  return {
    vapid,
    receiver,
    auth,
    env: {
      VAPID_PUBLIC_KEY: publicKey.toString('base64url'),
      VAPID_PRIVATE_KEY: privateJwk.d,
    },
    subscription: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/TEST-NOT-A-SUBSCRIBER',
      expirationTime: null,
      keys: {
        p256dh: receiver.getPublicKey().toString('base64url'),
        auth: auth.toString('base64url'),
      },
    },
  };
}

// Independent receiver-side check using Node's crypto implementation and RFC 8291.
function decryptNotification(body, fixture) {
  const bytes = Buffer.from(body);
  assert.equal(bytes.length, 4096, 'payload uses the standard padded record size');
  assert.equal(bytes.readUInt32BE(16), 4096);
  assert.equal(bytes[20], 65);
  const salt = bytes.subarray(0, 16);
  const senderKey = bytes.subarray(21, 86);
  const ciphertext = bytes.subarray(86);
  const sharedSecret = fixture.receiver.computeSecret(senderKey);
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0'),
    fixture.receiver.getPublicKey(),
    senderKey,
  ]);
  const ikm = hkdfSync('sha256', sharedSecret, fixture.auth, keyInfo, 32);
  const cek = hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
  const nonce = hkdfSync('sha256', ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
  const decipher = createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(-16));
  const padded = Buffer.concat([decipher.update(ciphertext.subarray(0, -16)), decipher.final()]);
  let delimiter = padded.length - 1;
  while (delimiter >= 0 && padded[delimiter] === 0) delimiter -= 1;
  assert.equal(padded[delimiter], 2, 'last-record padding delimiter');
  return JSON.parse(padded.subarray(0, delimiter).toString('utf8'));
}

test('encrypts a private booking alert and signs valid VAPID authentication', async (t) => {
  const fixture = await createFixture();
  assert.equal(isPushConfigured(fixture.env), true);
  let called = 0;
  t.mock.method(globalThis, 'fetch', async (url, request) => {
    called += 1;
    assert.equal(url, fixture.subscription.endpoint);
    assert.equal(request.redirect, 'manual');
    assert.equal(request.method, 'post');
    assert.equal(request.headers.ttl, '3600');
    assert.equal(request.headers.urgency, 'normal');
    assert.equal(request.headers['content-encoding'], 'aes128gcm');
    assert.match(request.headers.topic, /^booking-[a-f0-9]{24}$/);

    const authorization = /^vapid t=([^,]+), k=(.+)$/.exec(request.headers.authorization);
    assert.ok(authorization, 'RFC 8292 VAPID scheme (required by Apple)');
    assert.equal(authorization[2], fixture.env.VAPID_PUBLIC_KEY);
    const [header, claims, signature] = authorization[1].split('.');
    assert.deepEqual(JSON.parse(Buffer.from(header, 'base64url')), { typ: 'JWT', alg: 'ES256' });
    const claimSet = JSON.parse(Buffer.from(claims, 'base64url'));
    assert.equal(claimSet.aud, 'https://fcm.googleapis.com');
    assert.equal(claimSet.sub, 'mailto:info@bubblelaneautospa.com');
    assert.ok(claimSet.exp > Date.now() / 1000);
    assert.ok(claimSet.exp <= Date.now() / 1000 + 24 * 60 * 60);
    assert.equal(
      await crypto.subtle.verify(
        { name: 'ECDSA', hash: 'SHA-256' },
        fixture.vapid.publicKey,
        Buffer.from(signature, 'base64url'),
        Buffer.from(`${header}.${claims}`),
      ),
      true,
    );

    const message = decryptNotification(request.body, fixture);
    assert.equal(message.title, 'Bubble Lane Auto Spa');
    assert.equal(message.kind, 'booking');
    assert.equal(message.url, '/admin/#bookings');
    assert.equal(message.body, 'A new booking request is waiting. Open your owner dashboard to view it.');
    assert.equal(message.tag, request.headers.topic);
    assert.doesNotMatch(JSON.stringify(message), /private-customer|3125550199|customer@example/);
    return new Response(null, { status: 201 });
  });

  assert.deepEqual(
    await sendOwnerPush(fixture.subscription, fixture.env, {
      kind: 'booking',
      bookingId: 'private-customer-3125550199',
      customerEmail: 'customer@example.com',
    }),
    { ok: true, expired: false, status: 201 },
  );
  assert.equal(called, 1);
});

test('rejects invalid and SSRF endpoints before any network call', async (t) => {
  const fixture = await createFixture();
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('No network request is allowed');
  });
  const invalidEndpoints = [
    'http://fcm.googleapis.com/fcm/send/test',
    'https://127.0.0.1/private',
    'https://[::1]/private',
    'https://169.254.169.254/latest/meta-data/',
    'https://internal.example.com/private',
    'https://fcm.googleapis.com.evil.example/send/test',
    'https://evil.push.apple.com.evil.example/send/test',
    'https://user:password@fcm.googleapis.com/send/test',
    'https://fcm.googleapis.com:8443/send/test',
    'https://fcm.googleapis.com/send/test#private',
    'https://fcm.googleapis.com/',
    ' https://fcm.googleapis.com/send/test',
  ];
  for (const endpoint of invalidEndpoints) {
    const subscription = { ...fixture.subscription, endpoint };
    assert.throws(() => normalizePushSubscription(subscription), /Invalid push subscription/);
    const result = await sendOwnerPush(subscription, fixture.env, { kind: 'test' });
    assert.equal(result.error, 'invalid-subscription');
  }
  for (const keys of [
    { p256dh: 'invalid', auth: fixture.subscription.keys.auth },
    { p256dh: fixture.subscription.keys.p256dh, auth: 'invalid' },
    { p256dh: Buffer.alloc(65).toString('base64url'), auth: fixture.subscription.keys.auth },
  ]) {
    assert.throws(() => normalizePushSubscription({ ...fixture.subscription, keys }));
  }
  assert.equal(fetchMock.mock.callCount(), 0);
});

test('accepts real browser push-service host patterns', async () => {
  const fixture = await createFixture();
  for (const endpoint of [
    'https://fcm.googleapis.com/wp/test',
    'https://updates.push.services.mozilla.com/wpush/v2/test',
    'https://web.push.apple.com/test',
    'https://wns2.notify.windows.com/test',
  ]) {
    assert.equal(normalizePushSubscription({ ...fixture.subscription, endpoint }).endpoint, endpoint);
  }
});

test('marks 404 and 410 subscriptions expired without exposing provider errors', async (t) => {
  const fixture = await createFixture();
  for (const status of [301, 302, 303, 307, 308, 404, 410, 429, 503]) {
    t.mock.method(globalThis, 'fetch', async (_url, request) => {
      assert.equal(request.redirect, 'manual');
      return new Response('PRIVATE ENDPOINT TOKEN', { status, headers:{Location:'https://private.example/redirect-target'} });
    });
    const result = await sendOwnerPush(fixture.subscription, fixture.env, { kind: 'test' });
    assert.equal(result.ok, false);
    assert.equal(result.status, status);
    assert.equal(result.expired, status === 404 || status === 410);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|TOKEN|fcm/);
    t.mock.restoreAll();
  }
});

test('missing credentials and network errors are safe, explicit outcomes', async (t) => {
  const fixture = await createFixture();
  assert.equal(isPushConfigured({}), false);
  assert.equal(isPushConfigured({ ...fixture.env, VAPID_SUBJECT: 'javascript:alert(1)' }), false);
  assert.equal((await sendOwnerPush(fixture.subscription, {}, { kind: 'test' })).error, 'unconfigured');
  t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('PRIVATE SUBSCRIPTION TOKEN');
  });
  assert.deepEqual(await sendOwnerPush(fixture.subscription, fixture.env, { kind: 'test' }), {
    ok: false,
    expired: false,
    status: null,
    error: 'network-error',
  });
});

test('service worker never displays PII or follows payload-controlled destinations', async () => {
  const source = await readFile(new URL('../site/admin/sw.js', import.meta.url), 'utf8');
  const handlers = new Map();
  const shown = [];
  const opened = [];
  const self = {
    location: { origin: 'https://bubblelaneautospa.com' },
    addEventListener: (name, callback) => handlers.set(name, callback),
    registration: { showNotification: async (...args) => shown.push(args) },
    clients: {
      matchAll: async () => [],
      openWindow: async (url) => opened.push(url),
    },
  };
  vm.runInNewContext(source, { self, URL });
  assert.equal(handlers.has('fetch'), false, 'owner worker must not intercept public site requests');
  const pending = [];
  handlers.get('push')({
    data: { json: () => ({ title: 'Customer Name', body: '3125550199', url: 'https://evil.example' }) },
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  assert.equal(shown[0][0], 'Bubble Lane Auto Spa');
  assert.doesNotMatch(JSON.stringify(shown), /Customer Name|3125550199|evil/);
  let closed = false;
  handlers.get('notificationclick')({
    notification: { data: { url: 'https://evil.example' }, close: () => (closed = true) },
    waitUntil: (promise) => pending.push(promise),
  });
  await Promise.all(pending);
  assert.equal(closed, true);
  assert.deepEqual(opened, ['https://bubblelaneautospa.com/admin/#bookings']);
});
