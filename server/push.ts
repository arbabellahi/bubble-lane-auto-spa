import {
  buildPushPayload,
  type PushSubscription,
  type VapidKeys,
} from '@block65/webcrypto-web-push';

/** Only the public key may be returned to the authenticated owner's browser. */
export interface PushEnv {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
}

export type OwnerPushSubscription = PushSubscription;

export interface OwnerPushMessage {
  kind: 'booking' | 'test';
  bookingId?: string;
}

export interface OwnerPushResult {
  ok: boolean;
  /** The caller should remove subscriptions rejected with HTTP 404 or 410. */
  expired: boolean;
  status: number | null;
  error?:
    | 'unconfigured'
    | 'invalid-subscription'
    | 'invalid-message'
    | 'encryption-error'
    | 'subscription-expired'
    | 'push-service-rejected'
    | 'network-error';
}

export const OWNER_PUSH_TTL_SECONDS = 60 * 60;
const DEFAULT_SUBJECT = 'mailto:info@bubblelaneautospa.com';
const PUSH_TIMEOUT_MS = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function decodeBase64Url(value: unknown, maxLength = 160): Uint8Array | null {
  if (
    typeof value !== 'string' ||
    !value ||
    value.length > maxLength ||
    !/^[A-Za-z0-9_-]+={0,2}$/.test(value)
  ) {
    return null;
  }
  try {
    const unpadded = value.replace(/=+$/, '');
    if (unpadded.length % 4 === 1) return null;
    const standard = unpadded.replace(/-/g, '+').replace(/_/g, '/');
    const decoded = atob(standard + '='.repeat((4 - (standard.length % 4)) % 4));
    return Uint8Array.from(decoded, (character) => character.charCodeAt(0));
  } catch {
    return null;
  }
}

function encodeBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

/**
 * Browser push endpoints contain bearer-like credentials. Never log them or
 * forward them to arbitrary hosts, even when submitted by an owner session.
 */
function isAllowedPushHost(hostname: string): boolean {
  return (
    hostname === 'fcm.googleapis.com' ||
    hostname === 'updates.push.services.mozilla.com' ||
    /^[a-z0-9-]+\.push\.apple\.com$/.test(hostname) ||
    /^[a-z0-9-]+\.notify\.windows\.com$/.test(hostname)
  );
}

/** Throws a generic error that cannot disclose subscription secrets. */
export function normalizePushSubscription(input: unknown): OwnerPushSubscription {
  const invalid = () => new Error('Invalid push subscription');
  if (!isRecord(input) || !isRecord(input.keys)) throw invalid();
  if (
    typeof input.endpoint !== 'string' ||
    input.endpoint.length > 4096 ||
    input.endpoint !== input.endpoint.trim()
  ) {
    throw invalid();
  }

  let endpoint: URL;
  try {
    endpoint = new URL(input.endpoint);
  } catch {
    throw invalid();
  }
  if (
    endpoint.protocol !== 'https:' ||
    endpoint.username ||
    endpoint.password ||
    endpoint.port ||
    endpoint.hash ||
    endpoint.pathname === '/' ||
    !isAllowedPushHost(endpoint.hostname)
  ) {
    throw invalid();
  }

  const publicKey = decodeBase64Url(input.keys.p256dh);
  const auth = decodeBase64Url(input.keys.auth);
  if (publicKey?.length !== 65 || publicKey[0] !== 4 || auth?.length !== 16) {
    throw invalid();
  }

  const expirationTime = input.expirationTime ?? null;
  if (
    expirationTime !== null &&
    (typeof expirationTime !== 'number' ||
      !Number.isFinite(expirationTime) ||
      expirationTime < 0)
  ) {
    throw invalid();
  }

  return {
    endpoint: endpoint.href,
    expirationTime,
    keys: {
      p256dh: encodeBase64Url(publicKey),
      auth: encodeBase64Url(auth),
    },
  };
}

function getVapidKeys(env: PushEnv): VapidKeys | null {
  const publicKey = decodeBase64Url(env.VAPID_PUBLIC_KEY);
  const privateKey = decodeBase64Url(env.VAPID_PRIVATE_KEY);
  if (publicKey?.length !== 65 || publicKey[0] !== 4 || privateKey?.length !== 32) {
    return null;
  }

  const subject = env.VAPID_SUBJECT?.trim() || DEFAULT_SUBJECT;
  if (subject.length > 512) return null;
  if (!/^mailto:[^\s?@]+@[^\s?@]+\.[^\s?@]+$/.test(subject)) {
    try {
      const subjectUrl = new URL(subject);
      if (
        subjectUrl.protocol !== 'https:' ||
        subjectUrl.username ||
        subjectUrl.password ||
        subjectUrl.hash
      ) {
        return null;
      }
    } catch {
      return null;
    }
  }

  return {
    publicKey: encodeBase64Url(publicKey),
    privateKey: encodeBase64Url(privateKey),
    subject,
  };
}

/** Configuration presence only; an owner-clicked test verifies actual delivery. */
export function isPushConfigured(env: PushEnv): boolean {
  return getVapidKeys(env) !== null;
}

async function notificationTag(message: OwnerPushMessage): Promise<string> {
  if (message.kind === 'test') return 'owner-test';
  if (!message.bookingId) return 'booking-new';
  // A booking ID never appears directly on the lock screen or push provider.
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(message.bookingId)),
  );
  const identifier = Array.from(digest.slice(0, 12), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  return `booking-${identifier}`;
}

/**
 * Sends only a privacy-safe alert. The caller owns authorization, D1 persistence,
 * subscription selection, and retry policy. Never call this from a public GET.
 * Test sends must be initiated by an explicit authenticated owner action.
 */
export async function sendOwnerPush(
  input: OwnerPushSubscription,
  env: PushEnv,
  message: OwnerPushMessage,
): Promise<OwnerPushResult> {
  const vapid = getVapidKeys(env);
  if (!vapid) return { ok: false, expired: false, status: null, error: 'unconfigured' };

  let subscription: OwnerPushSubscription;
  try {
    subscription = normalizePushSubscription(input);
  } catch {
    return { ok: false, expired: false, status: null, error: 'invalid-subscription' };
  }
  if (
    !message ||
    !['booking', 'test'].includes(message.kind) ||
    (message.bookingId !== undefined &&
      (typeof message.bookingId !== 'string' || message.bookingId.length > 128))
  ) {
    return { ok: false, expired: false, status: null, error: 'invalid-message' };
  }

  let request: Awaited<ReturnType<typeof buildPushPayload>>;
  try {
    const tag = await notificationTag(message);
    request = await buildPushPayload(
      {
        data: {
          kind: message.kind,
          title: 'Bubble Lane Auto Spa',
          body:
            message.kind === 'test'
              ? 'Notifications are enabled. New booking alerts will appear here.'
              : 'A new booking request is waiting. Open your owner dashboard to view it.',
          tag,
          url: '/admin/#bookings',
        },
        options: { ttl: OWNER_PUSH_TTL_SECONDS, urgency: 'normal', topic: tag },
      },
      subscription,
      vapid,
    );
  } catch {
    // Do not return a library error: it can contain keys or endpoint credentials.
    return { ok: false, expired: false, status: null, error: 'encryption-error' };
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PUSH_TIMEOUT_MS);
  try {
    const response = await fetch(subscription.endpoint, {
      ...request,
      // Workers supports manual, not error. Non-2xx responses below are rejected;
      // no Location is followed and VAPID credentials stay on the allowed host.
      redirect: 'manual',
      signal: controller.signal,
    });
    // Provider response bodies may contain the endpoint; do not store or log them.
    try {
      await response.body?.cancel();
    } catch {
      // Delivery outcome is determined by status even if stream cleanup fails.
    }
    if (response.ok) return { ok: true, expired: false, status: response.status };
    const expired = response.status === 404 || response.status === 410;
    return {
      ok: false,
      expired,
      status: response.status,
      error: expired ? 'subscription-expired' : 'push-service-rejected',
    };
  } catch {
    return { ok: false, expired: false, status: null, error: 'network-error' };
  } finally {
    clearTimeout(timeout);
  }
}
