# Bubble Lane website redesign — December 2026

Branch `redesign/premium-auto-spa`, built from `7682244` (Sites version 60, deployed and verified on 2026-12-08).
Production stays on version 60 until the owner approves this release.

## Audit findings, by effect on trust, bookings and operations

| # | Finding (verified) | Effect | Fixed in this release |
|---|---|---|---|
| 1 | Saved business settings (revision 1) close **Monday** and open **Tuesday**. Every earlier source (defaults, README, social card, the site on Dec 6) said Tuesday closed. | Customers may drive over on the wrong day. Google receives the same hours through structured data. | **Not changed.** Settings are authoritative, so the site shows what is saved. Flagged to the owner. The admin now states “Customers will see: closed on …” above the hours. |
| 2 | Social preview image printed “Closed Tuesdays”. | Every shared link showed hours that disagree with the saved settings. | New card from the real storefront with no day-specific hours. |
| 3 | Service pages sent “Request” clicks back to the homepage before the form opened. | Extra page load and lost context mid-booking. | The request dialog renders on every page and opens in place; the old `/?service=…#request` links still work without JavaScript. |
| 4 | Several names for one service (“Regular exterior hand wash” / “Regular Hand Wash” / “Hand Wash”; “Basic Exterior” / “Basic Monthly”; “Inside & out” / “Inside & Out”). | Customers compare different words for the same thing. | One name per service, matching the business settings and request form, including structured data and the savings calculator. |
| 5 | Homepage: 11 stylesheets, 16 scripts, a 3D planet (three.js), animated bubbles; 661 KB on phone, 994 KB on desktop; 10,600 px long on phone with a near-empty “Our work” box until scripts ran. | Slow first view and a hero that showed an illustration, not the business. | 2 stylesheets, 7 scripts, real tunnel-entrance photo hero; homepage HTML 75 KB → 25 KB; 349 KB on phone before scrolling. |
| 6 | AI-rendered blue coupes and promotional graphics with baked-in text used as service imagery. The window-tint page showed the **same** illustration for standard and ceramic film. | Undercuts trust for a business selling real results. | Replaced with real shop and customer photos; the tint comparison illustrations were removed. |
| 7 | Car-manufacturer logo wall on the homepage. | Filler with trademark exposure. | Removed. |
| 8 | Structured data had no Instagram or TikTok profile. | Weaker entity links for local search. | `sameAs` now lists Google Maps, Instagram and TikTok; each service page has `Service` and `BreadcrumbList` data. |
| 9 | Two inline scripts blocked by the site’s own CSP on every page. | Console errors only. They are Cloudflare’s bot-check snippet injected at the edge, not site code. | No site change needed; the redesign adds no inline scripts and has zero console errors. |
| 10 | Gallery was a one-photo-at-a-time slider without the service visible at a glance. | Hard to see the range of work. | Labelled grid (“Porsche front · Diamond deep clean”), tap to enlarge, captions written as text only. |
| 11 | Lint: 53 errors (50 in the vendored three.js). | Noise that hides real problems. | 0 errors (21 old warnings remain). |

Security review (no change needed unless noted):
- Booking input is validated again on the server (names, phone, email, service, size, Chicago date, closed days, honeypot, same-origin check, rate limit, idempotent references). Re-tested below.
- Admin authorization relies on the `oai-authenticated-user-*` headers that ChatGPT Sites injects. **Safe on Sites; unsafe on any other host** (forged headers were accepted in a local test). Keep this release on Sites; replace auth before any move.
- No credentials or customer data in source or client code. Gallery captions and owner text are never written as HTML.
- `robots.txt` now disallows `/admin/` and `/api/`.

## What changed

- `site/assets/bl.css` — new design system; replaces about 30 stacked stylesheets.
- `site/assets/bl.js` — navigation, open-now line (Chicago time, saved hours and holidays), vehicle-size pricing, gallery, mobile action bar.
- `server/partials.ts` — header, footer, visit block, action bar and request dialog shared by every page.
- All public pages rebuilt: home, express wash, Inside & Out, detailing & hand wash, monthly passes, headlight restoration, window tint, engine-bay cleaning, dealers, privacy (wording unchanged), 404.
- Owner dashboard: plain-language closed-days summary in Business info.
- No URL changes; every indexed URL is kept, so no new redirects are needed. Existing redirects (`/ceramic-coating` → detailing, 410 for retired pages) are unchanged.
- Removed: 110 unused assets (3D planet, motion layers, legacy CSS/JS, AI renders, logo wall, old social card) and the tests that only covered them.

## Verification (local build of the release branch)

- `npm test`: 142 of 142 pass (7 new tests for the redesign).
- `npm run build`: passes. `scripts/verify-build.mjs` (the release helper’s compiled-app check with a temporary database): passes.
- `npm run lint`: 0 errors.
- Booking journeys in Chromium:
  - Phone, from an Instagram-tagged link, Gold SUV: $54.98, saved once, source `instagram / social / redesign-qa / bio-link`.
  - Desktop, from a Google Maps-tagged link, Full Detail: from $249.99, source `google / maps / gbp-website`.
  - Both appear once in the admin list with their source.
- Retry returns the same reference without a duplicate; a reused reference with different details is refused (409); invalid input 400; cross-site post 403; an old record with empty email, date and source lists as “Not recorded”.
- axe WCAG 2.1 A/AA: no violations on any public page at 360 px and 1440 px, or in the open request dialog.
- Internal links: 38 checked, all resolve (the 404 page’s own skip link aside).
- Screenshots reviewed at 360, 820 and 1440 px.

## Not verified / open

- **Email delivery.** Local tests used `gmail_reconciliation` mode, so no email was sent. Email acceptance and inbox placement are unverified for this release; production behaviour is unchanged by the redesign.
- **Monday vs Tuesday closure** (finding 1) needs the owner’s answer.
- **Gallery with production photos.** Locally the gallery shows the 2 built-in photos; production has 18 owner photos in R2, so the grid and “Show all” button are verified only against the API contract.
- **Migration 0007 on production** and a tagged production test booking: planned as part of the live smoke test after approval.
