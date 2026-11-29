declare namespace Cloudflare {
  interface Env {
    DB: D1Database;
    BUCKET: R2Bucket;
    ASSETS: Fetcher;
    BOOKING_EMAIL_MODE?: string;
    ADMIN_OWNER_EMAIL?: string;
    SESSION_SIGNING_KEY?: string;
    VAPID_PUBLIC_KEY?: string;
    VAPID_PRIVATE_KEY?: string;
    VAPID_SUBJECT?: string;
    OPENAI_API_KEY?: string;
  }
}
