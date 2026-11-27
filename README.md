# Bubble Lane Auto Spa

The existing Bubble Lane website retains its bright blue service-board identity, prices, booking form, gallery and optional illustrative car studio. The homepage now features owner-managed real photos, and a private owner dashboard provides photo controls, saved booking requests and optional phone notifications. This is the same Sites project and business domain, with a server added for durable storage and protected owner actions.

## Current experience

- **Brand and motion:** white, navy, bright blue, cyan and lime surfaces; bold italic headings; the supplied round logo and the exact brand region from the user’s service board. The original logo files remain unchanged in the assets.
- **Owner-managed opening:** full-frame real customer photos, captions below images, and manual Previous/Next, swipe and keyboard controls. The initial photos are the original front/rear interior after-cleaning images. The owner can upload, edit captions, set the cover, reorder, show/hide and remove slideshow images at `/admin/`. No automatic slideshow or scroll-driven scene changes.
- **Glossy soap bubbles:** bright white/cyan rims, soft reflections and transparent centers create visible depth against the blue background. Seventeen bubbles are distributed across three desktop sections, with eleven in the phone layout; sizes reach 120px and 76px respectively. Opening bubbles also occupy the space between the text and photo columns. CSS animates upward movement, gentle sway and soft fades; content remains above the decorative layer. The pause control, reduced-motion preference, offscreen state and hidden-page state stop their animation.
- **Prices first:** service-category tabs and package buttons show the selected price and a short benefit summary. Full inclusions, the comparison table and add-ons are available on demand. Vehicle-size pricing remains visible beside the selected package.
- **Optional car studio:** the existing foam-rinse demonstration and rotatable illustrative 3D coupe remain available. The studio is an expandable section on smaller screens so prices appear first. Rotation has buttons as well as pointer/touch controls.
- **Real results:** the front/rear before-and-after gallery retains four untouched customer photos, complete frames and links to the originals.
- **One request flow:** three steps collect service/vehicle, a preferred date and time window, and contact details. The final step sends the request directly from the website and shows an on-page receipt with a reference. The customer does not need an email app.

The earlier separate service finder, long introduction, detail feature, monthly section, fleet section and first-visit guide have been consolidated. They are not additional large sections in the current design.

## Business details and approved menu

| Item | Current value |
| --- | --- |
| Business | Bubble Lane Auto Spa LLC |
| Address | 731 Addison Road, Addison, IL 60101 |
| Telephone | (224) 323-6938 |
| Email | info@bubblelaneautospa.com |
| Regular hours | Monday and Wednesday–Sunday, 10am–6pm; Tuesday closed |
| Business domain | https://bubblelaneautospa.com — connected, with www and HTTPS active |

| Service | Menu price | Scope summary |
| --- | --- | --- |
| Basic Express | $9.99 | Presoak, soft-cloth tunnel wash and power air dry. |
| Ultimate Express | $19.99 | Basic plus underbody wash, triple foam, wheel cleaning, hand pre-scrub of tires/front/rear, hand towel dry and hand-applied tire shine. |
| Silver | $34.99 sedan | Ultimate exterior wash plus maintenance vacuum, interior glass, dash wipe and door jambs. |
| Gold | $49.99 sedan | Silver care with deep vacuum/air blow-out, vents/console/cup holders/panels and cleaning of 4 mats. |
| Diamond | $69.99 sedan | Gold care with 6 mats, leather/vinyl seat wipe-down and protectant on compatible surfaces. |
| Full Detail | From $249.99 | By appointment; vehicle condition, scope, final quote and availability confirmed by the team. |
| Hand Wash | Quote | Vehicle-specific options confirmed before the visit. |

Only **non-member Silver, Gold and Diamond** prices receive vehicle-size supplements: **+$4.99 for SUVs/crossovers** or **+$9.99 for three-row vehicles, pickups and vans**. Express prices, the full-detail starting price and quote-only services do not acquire those supplements. Prices use integer-cent arithmetic; for example, Gold for an SUV is $54.98 and Diamond for a large vehicle is $79.98.

Silver, Gold and Diamond are maintenance cleaning. Seat/carpet extraction, stains and heavy soil are quoted separately. Full-service add-ons remain carpet-mat shampoo $3.99 each, rubber-mat wash $2.99 each, Fresh Scent $2.99 as an optional fragrance rather than odor removal, and pet hair/heavy soil from $19.99 with scope and price approved before work.

Monthly passes are **an inquiry**, with options, prices and terms explained by the team. The Plans & offers section includes a regular-price visit-cost calculator and carries the visitor's chosen wash/frequency into the monthly request. The calculated amount is explicitly the pay-per-visit comparison, not a membership price. No confirmed monthly rates or visit allowances were supplied, so none are invented. Dealer/fleet care is also a quote request.

**BUBBLE20** is the first-visit 20% offer for Silver, Gold and Diamond. It discounts the regular service plus applicable vehicle-size supplement, rounded once to the nearest cent. Add-ons, Express, full detailing, hand wash, monthly and dealer/fleet services are excluded; it is one use per vehicle and cannot be combined with another offer. Staff confirms first-visit eligibility at check-in. The offer card previews regular and discounted sedan prices and opens the request with the coupon applied. Changing to an ineligible service removes the offer and explains why. The server recalculates the discount and stores it in the estimate and notes so owner notifications retain the offer. There is no automatic verification of prior visits or recurring billing.

The final public theme replaces stark white surfaces with pale aqua and ice blue, retaining navy text, blue sections and lime actions. `monthly-offers.css` styles the two compact value cards; `teal-refresh.css` provides the public surface colors. The final `luxury-motion.css` layer and its script add slow aqua lighting, a luminous photo frame, limited desktop bubble depth and an opacity transition on manual photo changes. Photos retain their full frames and captions, and the hero offer chip links directly to the discount card. Motion respects the existing pause control, reduced-motion preferences, offscreen state and page visibility.

## Request behavior and limits

`site/assets/request-flow.js` owns the three-step request dialog. It carries the selected service and applicable vehicle-size estimate into the request, updates the review when choices change, and preserves entered customer details when the dialog closes and reopens. Preferred dates are optional; validation uses America/Chicago, rejects past dates and Tuesdays, and treats time windows as preferences only.

The final action posts to the same-origin `/api/bookings` endpoint. The server independently validates contact information, service, vehicle size and Chicago date, rejects Tuesdays and past dates, recomputes the approved estimate, and saves the request in D1 before responding. The client shows an on-page receipt only after successful storage. An unchanged retry uses the same reference; the server deduplicates matching requests and rejects conflicting reuse. There are no payments, customer accounts or guaranteed time slots. Staff must contact the customer to confirm the appointment and final quote.

After storage, the server attempts an email backup through the already activated FormSubmit form, using the canonical business URL. The owner inbox at `/admin/#bookings` remains the record even when email or push fails. Provider acceptance does not establish inbox placement or actual phone delivery. The existing business inbox is `info@bubblelaneautospa.com`; no customer data or account connection determines the recipient. The www domain navigates to the apex before customer scripts run, preserving path/query/hash; an HTTP redirect also applies when the Worker receives the original hostname. Sites normalizes the www hostname before Worker dispatch in production, so request-origin validation recognizes only the three verified origins of this same Site. The separate www FormSubmit activation issue does not affect the new server flow.

## Owner tools

Open `https://bubblelaneautospa.com/admin/` and use Sign in with ChatGPT with the account that owns the Site. Native Site access policy verified the owner email during configuration; it is held only in the server runtime secret `ADMIN_OWNER_EMAIL`. The first matching trusted identity binds its Site-scoped user ID to D1. All later checks use that ID. Anonymous visitors and unrelated signed-in users cannot read requests, upload photos or change the showcase. The public Site stays public.

The owner can select several photos at once, review the upload queue and remove unwanted selections. The Choose photos action is available before selecting a file or loading the saved list. Each selected photo is prepared and uploaded sequentially to keep phone memory use bounded. Successfully saved items leave the queue; failed items stay available for a safe retry with the same upload ID. The server binds that ID to the image bytes and returns the existing photo on an unchanged retry, preventing duplicate uploads. Photo uploads accept JPEG, PNG and WebP. The owner UI creates an optimized JPEG with a maximum 2400px long edge. The server verifies raster signatures and dimensions, enforces an 8 MB upload limit and a 30-photo cap, and uses generated R2 object keys. Captions and alt descriptions remain plain text. Keep at least one visible photo; the first visible image is the cover. Built-in original photos remain in the separate customer results gallery even when removed from the opening slideshow. HEIC files require browser decoding/conversion; unsupported files receive a clear message to choose JPEG/PNG/WebP.

Phone alerts are optional and enabled separately on each device. On iPhone, open the dashboard in Safari, use Share → Add to Home Screen, reopen the owner app and tap Enable alerts. The owner must grant notification permission and use Send a test alert to verify actual device delivery. VAPID keys are stored in Sites runtime secrets. Push messages contain only a generic new-request notice and the private dashboard link; no customer name, phone, email, car or appointment details appear on the lock screen. Notifications expire after one hour. Expired subscriptions are removed; there is no automatic scheduled retry service. Email remains a backup. Existing older email submissions are not imported into the new dashboard.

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

`site/assets/front-before.jpg`, `front-after.jpg`, `rear-before.jpg` and `rear-after.jpg` are the original, unchanged customer photographs. The gallery preserves their frames and accurately notes the different camera viewpoints.

The supplied round and neon JPEG logo files are retained unchanged. The round logo appears in the header/footer. `bubble-lane-board-brand.webp` is an exact rendered brand region from the user’s vector service-board PDF, rather than a generated replacement logo; it appears in the compact brand/options strip.

The three existing blue studio coupe scenes were generated earlier from the approved blue/cyan concept. Their optimized WebP files are served; high-resolution PNG masters remain in source. The current bubble animation is produced with code. The rotatable coupe is an original illustrative WebGL model with a software compatibility renderer. The polishing scene is illustrative and does not establish paint correction as an included service.

Roboto Black normal and italic are self-hosted in `site/assets/fonts/`. Keep the font files, `LICENSE-APACHE-2.0.txt` and `ROBOTO-NOTICE.txt` together in distributions. No remotely loaded font service is required.

## Editing guide

| Concern | Files |
| --- | --- |
| Page content, initial menu, structured data, contact links | `site/index.html` |
| Base responsive layout and legacy component styling | `site/assets/site.css` |
| Comparison and customer controls | `site/assets/customer-guide.css` |
| Printed-board typography and color system | `site/assets/board-theme.css` |
| Final condensed layout and progressive disclosures | `site/assets/final-experience.css` |
| Animated glass bubbles and lifecycle handling | `site/assets/bubbles.css`, `site/assets/bubbles.js` |
| Three-step request presentation and behavior | `site/assets/booking.css`, `site/assets/request-flow.js` |
| Menu data/arithmetic, rinse and photo controls | `site/assets/site.js` |
| Illustrative 3D model and rotation | `site/assets/hero-3d.js` |
| Privacy and contact behavior description | `site/privacy.html` |
| Canonical-domain discovery | `site/sitemap.xml`, `site/robots.txt` |

When prices change, update the menu data in `site.js`, the quote map in `request-flow.js` and the authoritative server map in `server/bookings.ts`, plus initial HTML, request options, comparison defaults, structured data and the no-JavaScript menu. Preserve the non-member/full-service fee rule and quote-only distinctions. The CSS layers are loaded in the order shown in `index.html`; final layout, bubbles and booking styles follow the earlier layers.

## Quality and motion improvements

The optional 3D scene initializes on demand and reuses static geometry matrices; WebGL recovery restores the viewing angle. The real-photo hero has no autoplay or scroll-linked parallax. Rinse progress is measured from a small sample instead of reading the full canvas repeatedly. Decorative pause controls cover bubbles, the sheen and the scroll indicator, and the sheen stops when its studio is offscreen.

Phone layouts preserve footer clearance above the bottom action bar, safe-area padding and usable control sizes. Booking grids can shrink without horizontal overflow, and photo dialogs fit complete images and captions in landscape viewports.

## Verification

The earlier v8 customer UI and animation release received desktop/mobile browser review. The current update receives TypeScript/build checks and focused storage, authorization, pricing, retry, image-validation, caption and push encryption tests. Bulk caption behavior is exercised with DOM/API mocks. The small soap bubbles received desktop browser review, including pause/resume, offscreen animation states, clear service controls and no horizontal overflow. Signed-in physical-device uploads and a live model response are not claimed until the secure API connection is activated and tested. The final published status and deployment checks are reported in chat.

FormSubmit activation was accepted in a clearly marked test after the owner activated the form. The owner reported email notifications going to Spam, which prompted the durable inbox and optional phone alert implementation. Acceptance by FormSubmit or a browser push service does not mean an inbox or physical-device notification was observed. No customer appointment or payment is created by the verification suite; all external notification calls in automated tests are mocked.

## Design context

The final design combines the supplied cinematic automotive reference, Bubble Lane’s logos/service board, and competitor-informed clarity around prices, service choice, location and contact. Earlier large guide sections were intentionally condensed in the current implementation.

Research references included official pages for WashU Villa Park, Richie’s, Jet Brite Addison, Tommy’s Lombard and Prime Detailing. Their navigation and service-presentation patterns informed the work; competitor imagery, reviews, commercial terms and copy were not reused. Staff-performed interior care is not claimed to be exclusive in the area.

Live calendar reservations, membership billing/management, review display and gift-card sales remain separate integrations and are not enabled in this release.
