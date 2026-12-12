# Bubble Lane Auto Spa

The Bubble Lane website: a 3D "wash journey" home page, settings-driven prices and hours, a request form on every page, and a private owner dashboard that provides photo controls, saved booking requests and optional phone notifications. This is the same Sites project and business domain, with a server added for durable storage and protected owner actions.

## Current experience (2026-12 "Electric Wash" design)

- **The wash journey.** The home page opens on one 3D car. Scrolling takes it through six stops (arrive, Express tunnel, Inside & Out, hand wash and detail, specialty work, monthly passes); each stop shows its prices and one action for that kind of customer, and pins on the car name what is cleaned there. The car can be dragged to spin. Source and build notes: `src3d/README.md`.
- **Works without the 3D.** With reduced motion, data saver, no WebGL, a very short window or no scripts, the same six chapters are shown as a plain column with still images (`site/assets/wash/`). Every price and link is in the page HTML either way.
- **One design system.** `site/assets/bl.css` (the logo's navy, ocean blue #0077CC as the signature blue, aqua, white and silver, with the brand's neon green #C6F219 for prices and the Express sign; Bricolage Grotesque and Inter) styles every public page and the request dialog. `site/assets/bl.js` handles navigation, the open-now line, Inside & Out vehicle-size pricing, the package stack, the labelled work gallery and the mobile action bar. `site/assets/bl-journey.js` drives the journey.
- **Shared shell.** `server/partials.ts` renders the header, footer, visit block, mobile action bar and request dialog into every page (`<!--site-header-->`, `<!--site-footer-->`, `<!--visit-->`, `<!--action-bar-->`, `<!--request-dialog-->`). The request form opens in place on every page.
- **Real photography for real work.** Shop and customer-car photos (`site/assets/work/`), the owner-managed gallery from `/api/hero-photos`, real before/after interiors and headlights. The 3D car is labelled as an illustration and credited at `/privacy#credits`.
- **Settings-driven content.** Prices, hours, offers and service availability come from the owner's saved business settings through the `[[...]]` template fields. Nothing about hours or prices is hard-coded in the pages; a service that is switched off also leaves the journey.
- See `docs/redesign-3d-wash-journey.md` for this release and `docs/redesign-2026-12.md` for the audit behind the earlier rebuild.

## Business details and approved menu

| Item | Current value |
| --- | --- |
| Business | Bubble Lane Auto Spa LLC |
| Address | 731 Addison Road, Addison, IL 60101 |
| Telephone | (224) 323-6938 |
| Email | info@bubblelaneautospa.com |
| Regular hours | Tuesday–Sunday, 9:30am–5:30pm; Monday closed |
| Business domain | https://bubblelaneautospa.com — connected, with www and HTTPS active |

| Service | Menu price | Scope summary |
| --- | --- | --- |
| Basic Express | $9.99 | Presoak and exterior scrub (no tire scrub), soft-cloth tunnel wash, power air dry and hand-dried windows. |
| Ultimate Express | $19.99 | Basic plus hand pre-scrub of tires/front/rear, underbody wash, triple foam, wheel cleaning, a full hand towel dry and hand-applied tire shine. |
| Silver | $34.99 sedan | Ultimate exterior wash plus maintenance vacuum, interior glass, dash wipe and door jambs. |
| Gold | $49.99 sedan | Silver care with deep vacuum/air blow-out, vents/console/cup holders/panels and rubber floor-mat wash. |
| Diamond | $69.99 sedan | Gold care with rubber-mat wash, leather/vinyl seat wipe-down and protectant on compatible surfaces. |
| Full Detail | From $249.99 | By appointment; vehicle condition, scope, final price and availability confirmed by the team. |
| Hand Wash | Quote | Vehicle-specific options confirmed before the visit. |

Only **non-member Silver, Gold and Diamond** prices receive vehicle-size supplements: **+$4.99 for SUVs/crossovers** or **+$9.99 for three-row vehicles, pickups and vans**. Express prices, the full-detail starting price and quote-only services do not acquire those supplements. Prices use integer-cent arithmetic; for example, Gold for an SUV is $54.98 and Diamond for a large vehicle is $79.98.

Silver, Gold and Diamond are maintenance cleaning. Seat/carpet extraction, stains and heavy soil are priced separately. The latest printed board sets the all-mats add-on (carpet shampoo or rubber wash) at $4.99; Fresh Scent remains $2.99 as an optional fragrance rather than odor removal, and pet hair/heavy soil starts at $19.99 with scope and price approved before work. The printed Gold/Diamond inclusions say rubber floor-mat wash without a four/six-mat limit, so the website uses that wording.

### Printed monthly plans and current offers

The supplied finished monthly-passes PDF and large service-board PDF supersede the earlier three-tier draft. Prices and service allowances now match the printed plans:

| Plan | Regular month | First month with BUBBLE20 | Allowance |
| --- | --- | --- | --- |
| Basic Monthly (exterior) | $19.99 | $15.99 | Up to one wash per day during opening hours |
| Ultimate Monthly (exterior) | $34.99 | $27.99 | Up to one wash per day during opening hours |
| Silver Monthly (Inside & Out) | $89.99, sedan | $71.99, sedan | 4 visits per billing month, max one per day |
| Gold Monthly (Inside & Out) | $129.99, sedan | $103.99, sedan | 4 visits per billing month, max one per day |
| Diamond Monthly (Inside & Out) | $179.99, sedan | $143.99, sedan | 4 visits per billing month, max one per day |

One vehicle per pass. Inside & Out visits do not roll over. Activated passes renew monthly until canceled. Larger Inside & Out vehicles receive a **From** estimate based on sedan pricing; the actual membership rate is confirmed before activation. Do not apply the single-visit $4.99/$9.99 size supplements to memberships. Activation, eligibility, payment and cancellation arrangements are handled at the spa. An online request does not enroll, charge or start recurring billing. Heavy pet hair, sand, trash and additional care are separate.

**BUBBLE20** gives new members 20% off their first membership month, then the regular rate. It replaces the printed older **$20 off** offer. The selector shows first-month and ongoing rates together, the selected plan's benefits, and savings versus four regular visits. The desktop gutter callout points to plans and hides near relevant sections, on phones, and when the request dialog is open.

**BUBBLE10** is 10% off a first single-visit Basic Express, Ultimate Express, Silver, Gold, Diamond or Full Detail. It includes applicable full-service vehicle supplements. Full Detail keeps its starting-price qualifier (from $249.99 before the offer; from $224.99 with BUBBLE10); staff confirms final scope and price before work. Add-ons, hand washing, appointment-care inquiries, memberships and dealer/fleet care are excluded. One first-visit offer per vehicle; staff confirms eligibility before service. There is no return-visit offer and BUBBLE15 is retired.

Only one eligible code can be selected. Offers cannot stack. Client and server calculate discounts in integer cents, rounding the discount once; the server ignores supplied client totals. Switching between memberships and single-visit services clears an incompatible offer and explains why. The authoritative amount, coupon, eligibility notes, monthly allowance and ongoing rate are retained in durable requests and owner notifications. There is no automated redemption-history verification.

Reviews and photos are optional and **never required for a discount or a particular star rating**. The separate review invitation uses the exact Google review URL decoded from the supplied four-panel print's QR: `https://search.google.com/local/writereview?placeid=ChIJwU73bcayD4gRsXKPGFNo5nI`. Google prohibits review incentives; the FTC prohibits incentives conditioned on positive sentiment. No five-star incentive, fake review, aggregate rating or fabricated review count is published.

A compact expandable service list mirrors the board's ceramic window tint, ceramic coating, paint protection film, remote starters and engine wash. These accept appointment inquiries without inventing fixed rates. Dealer/fleet requests use business-care wording. Only Hand Wash advertises asking for a quote.

The final public theme replaces stark white surfaces with pale aqua and ice blue, retaining navy text, blue sections and lime actions. `monthly-offers.css` styles the two compact value cards; `teal-refresh.css` provides the public surface colors. The final `luxury-motion.css` layer and its script add slow aqua lighting, a luminous photo frame, limited desktop bubble depth and an opacity transition on manual photo changes. Photos retain their full frames and captions, and the hero offer chip links directly to the monthly plans. Motion respects the existing pause control, reduced-motion preferences, offscreen state and page visibility.

## Request behavior and limits

`site/assets/request-flow.js` owns the three-step request dialog. It carries the selected service and applicable vehicle-size estimate into the request, updates the review when choices change, and preserves entered customer details when the dialog closes and reopens. Preferred dates are optional; validation uses America/Chicago, rejects past dates and closed days (Mondays and holiday closures by default), and treats time windows as preferences only.

The final action posts to the same-origin `/api/bookings` endpoint. The server independently validates contact information, service, vehicle size and Chicago date, rejects closed days and past dates, recomputes the approved estimate, and saves the request in D1 before responding. The client shows an on-page receipt only after successful storage. An unchanged retry uses the same reference; the server deduplicates matching requests and rejects conflicting reuse. There are no payments, customer accounts or guaranteed time slots. Staff must contact the customer to confirm the appointment and service details.

With BOOKING_EMAIL_MODE=gmail_reconciliation, the booking and email queue flag are saved together. The linked hourly Bubble Lane Gmail reconciliation reads all saved bookings, checks the owner mailbox by reference and sends a minimal alert for missing references. The dashboard lets the owner look up the reference in Gmail and record verified receipt. In the legacy configuration the server attempts FormSubmit immediately. The owner inbox at `/admin/#bookings` remains the record even when email or push fails. Provider acceptance does not establish inbox placement or actual phone delivery. The existing business inbox is `info@bubblelaneautospa.com`; no customer data or account connection determines the recipient. The www domain navigates to the apex before customer scripts run, preserving path/query/hash; an HTTP redirect also applies when the Worker receives the original hostname. Sites normalizes the www hostname before Worker dispatch in production, so request-origin validation recognizes only the three verified origins of this same Site. The separate www FormSubmit activation issue does not affect the new server flow.

Each request also records where the visit came from: `site/assets/visit-source.js` keeps `utm_source`, `utm_medium`, `utm_campaign`, `utm_content` and the referrer host in `sessionStorage` for the visit, the request sends them, the server re-validates them into five nullable `bookings` columns (migration `0007_booking_source.sql`), and the owner dashboard shows a Source line. Requests without a source show "Not recorded". See `docs/booking-source.md`.

## Owner tools

Open `https://bubblelaneautospa.com/admin/` and use Sign in with ChatGPT with the account that owns the Site. Native Site access policy verified the owner email during configuration; it is held only in the server runtime secret `ADMIN_OWNER_EMAIL`. The first matching trusted identity binds its Site-scoped user ID to D1. All later checks use that ID. Anonymous visitors and unrelated signed-in users cannot read requests, upload photos or change the showcase. The public Site stays public.

The owner can select several photos at once, review the upload queue and remove unwanted selections. The Choose photos action is available before selecting a file or loading the saved list. Each selected photo is prepared and uploaded sequentially to keep phone memory use bounded. Successfully saved items leave the queue; failed items stay available for a safe retry with the same upload ID. The server binds that ID to the image bytes and returns the existing photo on an unchanged retry, preventing duplicate uploads. Photo uploads accept JPEG, PNG and WebP. The owner UI creates an optimized JPEG with a maximum 2400px long edge. The server verifies raster signatures and dimensions, enforces an 8 MB upload limit and a 30-photo cap, and uses generated R2 object keys. Captions and alt descriptions remain plain text. Keep at least one visible photo; the first visible image is the cover. Built-in original photos remain in the separate customer results gallery even when removed from the opening slideshow. HEIC files require browser decoding/conversion; unsupported files receive a clear message to choose JPEG/PNG/WebP.

Phone alerts are optional and enabled separately on each device. On iPhone, open the dashboard in Safari, use Share → Add to Home Screen, reopen the owner app and tap Enable alerts. The owner must grant notification permission and use Send a test alert to verify actual device delivery. VAPID keys are stored in Sites runtime secrets. Push messages contain only a generic new-request notice and the private dashboard link; no customer name, phone, email, car or appointment details appear on the lock screen. Notifications expire after one hour. Expired subscriptions are removed; there is no automatic retry for device push. The Gmail reconciliation runs independently. Existing older email submissions are not imported into the new dashboard.

Private pages and data have no-store caching. The service worker covers `/admin/` only and does not cache or intercept customer pages. Administrative writes require both a trusted owner identity and a same-origin CSRF token. Customer booking requests have same-origin checks, a honeypot, bounded input and rate limits. The owner dashboard's status changes organize the inbox; they do not automatically contact the customer.

### Automatic bulk descriptions

When the approved `OPENAI_API_KEY` runtime secret is configured, selecting a batch automatically fills a separate caption and accessible image description for every prepared photo. No individual editing or approval is required: one Upload button publishes the batch. Optional edits stay collapsed; a late model response cannot replace owner edits. One Retry descriptions button retries the failed descriptions in a batch without regenerating successful ones. If the connection is absent or fails, the portal explains that state and permits normal uploads with the existing standard caption.

The owner-only, CSRF-protected `/api/admin/photos/describe` endpoint sends a reencoded 1200px JPEG preview to the OpenAI Responses API, using `gpt-6-luna`, low image detail, structured text output and `store: false`. Original filenames and metadata are not included. The prompt restricts wording to visible content and excludes guessed makes/models, services, before/after claims, identifiers and promotional claims. This reduces unsupported wording but does not make model descriptions infallible; optional edits remain available. Describing a photo does not publish it or put its draft preview into R2.

Requests have a 30-second provider deadline and bounded image/output sizes. Only validated caption/alt text is returned. A seven-day text cache and expiring per-image lock avoid duplicate generation on matching retries; fresh calls are limited to 60 per hour and 120 per day for the owner. Provider errors are sanitized. API account access and billing must be active; a configured secret alone does not verify a live model response. All automated caption tests use mocked external calls. Provision credentials through the supported secure OpenAI setup flow, then native Sites runtime secrets; never embed them in client code or tracked files.

## Complete photo captions

The owner-managed hero displays both the website caption and the owner's description beneath each photo. The existing `alt` storage field continues to hold that description, so previously saved service details appear immediately without rewriting catalog data. Identical caption/description text appears only once. The separate image alternative stays concise when the visible description is long.

Both manual fields accept up to 1,000 characters through upload and editing. Multiline editors, public captions and owner previews preserve line breaks and wrap long words. Uploads normalize multipart CRLF line endings before length validation. Automatic generated captions retain their independent 160/180-character bounds. This change needs no database migration and does not alter photos, prices, booking, hours or animations.

## Source and hosting

- `site/` retains the existing public HTML, CSS, images and JavaScript.
- `site/admin/owner.html` is bundled server-side and served only after authorization.
- `server/` implements owner authorization, photos, booking storage, email backup and push notifications.
- `db/schema.ts` and generated `drizzle/` files define D1 tables. Migrations are schema-only and must not be edited after application.
- `worker/index.ts` preserves the Sites request wrapper; `vite.config.ts` preserves `sites()` and builds the Cloudflare assets binding.
- `.openai/hosting.json` retains the existing project ID, declares logical `DB` and `BUCKET` bindings, and omits `static`.
- `npm run build` prepares unchanged public assets under `public/`, then emits `dist/server/index.js`, deployment metadata and client assets. Use the Sites build and source helpers for publication.
- `python3 build_preview.py` is a legacy frontend-only export; it does not provide booking storage, authentication or uploads and must not be published as the current product.
- The earlier release ZIP is historical and does not contain these server-backed features.

Production runtime configuration is held outside the repository. Key names are documented in `.env.example`; no actual credentials belong in source, manifests, logs or browser code. Sites provisions D1/R2 through the supported deployment workflow. There is no separate storage account requirement.

The public domain remains https://bubblelaneautospa.com and the platform URL remains https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site. The www host redirects to the business-domain apex. Existing public audience and domain bindings are preserved.

## Asset provenance and licenses

`site/assets/front-before.jpg`, `front-after.jpg`, `rear-before.jpg` and `rear-after.jpg` are the original, unchanged customer photographs. The gallery preserves their frames and notes the different camera viewpoints.

`site/assets/work/*.webp` are resized copies (metadata removed) of the owner's December 2026 shop and customer-car photos: the tunnel entrance and sign, a foam pre-wash, a BMW M5 outside the building and its interior. No license plates or faces are visible. `bubble-lane-social-2026.jpg` is built from the tunnel-entrance photo and the existing wordmark, and intentionally carries no day-specific hours.

Inter and Bricolage Grotesque are self-hosted as Latin WOFF2 subsets in `site/assets/fonts/` under the SIL Open Font License (`OFL.txt` alongside each). Roboto files remain for the owner dashboard.

## Editing guide

| Concern | Files |
| --- | --- |
| Design system (all public pages and the request dialog) | `site/assets/bl.css` |
| Live lane chip, wash outlook, seasonal gift banner | `site/assets/visit-status.css` |
| Navigation, open-now line, size pricing, package stack, gallery, action bar | `site/assets/bl.js` |
| Home page wash journey (scroll, chapters, pins, fallbacks) | `site/assets/bl-journey.js`, layout choice in `site/assets/canonical-domain.js` |
| 3D engine and car model (built files are committed) | `src3d/` → `site/assets/bl3d.js`, `site/assets/models/car.glb` |
| Header, footer, visit block, action bar, request dialog | `server/partials.ts` |
| Page content and structured data | `site/index.html`, `site/*/index.html`, `site/privacy.html`, `site/404.html` |
| Request steps, estimates and submission | `site/assets/request-flow.js` (server rules in `server/bookings.ts`) |
| Visit-source attribution | `site/assets/visit-source.js` |
| Hand wash and specialty cards (server-rendered) | `server/hand-wash-markup.ts`, `server/specialties.ts` |
| Canonical-domain discovery | `site/sitemap.xml`, `site/robots.txt` |

Prices, hours, offers and availability are edited in the owner dashboard (Business info), not in the HTML. Pages read them through `[[price:Name]]`, `[[hours]]`, `[[hide:Name]]` and the other fields in `server/public-catalog.ts`. When adding a service, update `server/business-defaults.json`, the request options in `server/partials.ts`, the quote map in `request-flow.js` and the server map in `server/bookings.ts`.

## Verification

The "Electric Wash" design was verified with the full test suite, the production build, the release helper's compiled-app check (`scripts/verify-build.mjs`, which also fetches the 3D engine, model and stills from the built site), end-to-end booking journeys in a browser (phone and desktop, with source tags), an axe WCAG 2.1 AA scan of every public page and the open dialog, an internal link check, and rendered reviews of the journey at seven window sizes plus the reduced-motion version. The 3D was checked with a software renderer in Chromium; frame rate on real devices, Safari and Firefox were not tested. Details are in `docs/redesign-3d-wash-journey.md` (and `docs/redesign-2026-12.md` for the earlier rebuild).

Provider acceptance (FormSubmit, push services) does not mean an inbox or device notification was observed. All external notification calls in automated tests are mocked.

## Design context

The final design combines the supplied cinematic automotive reference, Bubble Lane’s logos/service board, and competitor-informed clarity around prices, service choice, location and contact. Earlier large guide sections were intentionally condensed in the current implementation.

Research references included official pages for WashU Villa Park, Richie’s, Jet Brite Addison, Tommy’s Lombard and Prime Detailing. Their navigation and service-presentation patterns informed the work; competitor imagery, reviews, commercial terms and copy were not reused. Staff-performed interior care is not claimed to be exclusive in the area.

Live calendar reservations, membership billing/management, review display and gift-card sales remain separate integrations and are not enabled in this release.
