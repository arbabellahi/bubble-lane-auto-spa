# Where a booking request came from

Status: prepared on branch `booking-source-tracking`. Not deployed, not pushed, no production migration run.

## What it does

1. `site/assets/visit-source.js` runs on every customer page (home, privacy, the service pages). When a visitor lands it reads five things and nothing else:
   `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and the host name of `document.referrer` (for example `l.instagram.com`; never its path or query).
2. They are kept in `sessionStorage` under `bl_visit_source` for that browser tab only. No cookies, no third-party analytics, no network request of its own.
   A later link with tags replaces an earlier source; otherwise the first source of the visit stays. Moving between our own pages is not a source.
3. `site/assets/request-flow.js` adds those fields to the request it already sends to `POST /api/bookings`. A direct visit sends none of them.
4. `server/bookings.ts` (`validateSource`) checks each value again: lowercase `a-z 0-9 _ . -`, up to 64 characters (host up to 100). Anything else (an email, spaces, slashes, long text, non-strings) is dropped, never trimmed, and never blocks the request.
   Valid values go into five new nullable columns of `bookings`. The source is not part of the booking fingerprint, the owner email or the push alert.
5. `GET /api/admin/bookings` returns `utmSource`, `utmMedium`, `utmCampaign`, `utmContent`, `referrerHost` (null when not recorded). The admin list shows a "Source" line on each request card:
   `instagram / bio / profile / ig-bio` with "Sent by l.instagram.com" underneath, "Link from google.com" when only a referrer is known, or "Not recorded" for older requests and direct visits.

Not stored: IP address, user agent, any other query parameter, the referrer path, any personal data. The privacy page has one added paragraph ("Where a request came from").

## Migration

`drizzle/0007_booking_source.sql` adds five nullable text columns (`utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `referrer_host`) with `ALTER TABLE ... ADD`. Existing rows are untouched and read as NULL. No index (the volume is small). `db/schema.ts`, `drizzle/meta/_journal.json` and `drizzle/meta/0007_snapshot.json` are updated to match; the snapshot was derived from `0006_snapshot.json` by script because `drizzle-kit` could not be run offline. Regenerate it with `npm run db:generate` if you prefer a tool-made file (it should produce no further change).

Deploy order does not matter for customers: if this code goes live before the migration, `createBooking` retries the insert without the source columns and the request is saved (the source is lost for that request only). If the migration goes live first, the old code is unaffected.

## Tests

- `tests/visit-source.test.mjs` (also runs on older Node): label and host rules, own-site referrer ignored, tagged link beats earlier source, sessionStorage across pages, no cookies, blocked or corrupt storage, payload contents, admin "Source" line for old and new requests, every customer page loads the script.
- `tests/owner-booking.test.mjs` (needs Node 22.15 or newer, as the whole file does): a request saved with its source and shown in the inbox, dirty values dropped without blocking, old requests and direct visits still listed, retries never duplicate or rewrite the source, saving still works before the migration is applied.

Run all with `npm test`.

## Manual test (about 5 minutes, local only)

1. Node 22.13 or newer; `npm run install:ci`. Optional check first: `npm run build` then `node scripts/verify-build.mjs` applies every migration, including 0007, to a throwaway local database and checks the Worker.
2. `npm run dev` (local preview with a local D1 and a mocked owner sign-in; it never touches the production database). If the local database has no tables yet, apply `drizzle/0000_*.sql` to `drizzle/0007_booking_source.sql` in order to the LOCAL database only (for example `npx wrangler d1 execute DB --local --file drizzle/<file>`, one file at a time).
   Open the printed local address with `/?utm_source=instagram&utm_medium=bio&utm_content=ig-bio` and send a test request with a made-up name and a 555 phone number.
3. Open `/admin/` locally (the local sign-in applies), choose Bookings: the new card shows `Source  instagram / bio / ig-bio`.
4. Open the site again with no parameters in a new tab, send another test request: the card shows `Source  Not recorded`.
5. Optional: in the browser console, `sessionStorage.getItem('bl_visit_source')` shows only the labels; Application > Cookies shows none added by this feature.
6. Delete the local test data afterwards (the local database folder under `.wrangler/` or `.vite`, whichever the preview created).
