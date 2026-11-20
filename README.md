# Bubble Lane Auto Spa

The final website combines Bubble Lane’s bright blue service-board identity with the existing cinematic blue coupe. It is a shorter, responsive customer journey: an opening car story, clear service prices, real customer results, compact monthly/fleet options, and location details with a short FAQ. Website files are static and self-hosted; booking submissions use FormSubmit for delivery to the business inbox.

## Current experience

- **Brand and motion:** white, navy, bright blue, cyan and lime surfaces; bold italic headings; the supplied round logo and the exact brand region from the user’s service board. The original logo files remain unchanged in the assets.
- **Cinematic opening:** the existing blue-coupe shine, foam-wash and detail scenes respond to scrolling or direct scene selection. These are labeled illustrations, separate from the real customer gallery.
- **Code-drawn glass bubbles:** responsive CSS/JavaScript bubbles add depth and gentle motion on desktop and phones. No new image generation is needed for the bubbles. The pause control, reduced-motion preference, offscreen state and hidden-page state stop their animation.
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

Monthly passes are **an inquiry**, with options, prices and terms explained by the team. Dealer/fleet care is also a quote request. The website does not invent membership terms, discounts, service durations, live availability, reviews or guarantees.

## Request behavior and limits

`site/assets/request-flow.js` owns the three-step request dialog. It carries the selected service and applicable vehicle-size estimate into the request, updates the review when choices change, and preserves entered customer details when the dialog closes and reopens. Preferred dates are optional; validation uses America/Chicago, rejects past dates and Tuesdays, and treats time windows as preferences only.

The final action makes a JSON POST to `https://formsubmit.co/ajax/info@bubblelaneautospa.com`. FormSubmit routes the notification to the existing business inbox, with the service, vehicle, price estimate, preferred Chicago date/time, customer contact details and notes. An HTTP success plus an explicit accepted response is required before showing the receipt. Invalid responses, timeouts and rejected submissions keep the customer’s details available and show a call fallback. Sending disables duplicate taps; reopening a completed dialog shows its existing receipt until the customer explicitly starts another request. A reference is reused for an unchanged retry so the team can recognize duplicates; it is not server-side idempotency or a reserved appointment. There are no online payments, customer accounts, calendar integrations or confirmed booking slots. The team confirms the time, scope and final quote.

**Owner setup:** FormSubmit requires the owner to activate the form using the email sent to info@bubblelaneautospa.com before notifications are delivered. The declared form URL is consistently https://bubblelaneautospa.com/ for both apex and www. An accepted provider response confirms submission acceptance, not inbox delivery or appointment confirmation. FormSubmit documents a 30-day submission archive and queues requests pending activation. Customer confirmation email is not promised because the AJAX integration does not support autoresponse. No API key is embedded in the website. A honeypot and provider spam filtering are used; no CAPTCHA bypass is requested. See https://formsubmit.co/documentation and https://formsubmit.co/help.

## Source, hosting and portable release

- `site/` is the complete portable website, with business-domain canonical and discovery URLs.
- `releases/START_HERE.txt` and the ZIP below are retained from the earlier portable handoff; the current published source is `site/`.
- `releases/Bubble_Lane_Website_Ready_To_Upload.zip` is the packaged release produced by the owner’s release workflow.
- `python3 build_preview.py` copies the portable source to `dist/`, preserves production-domain canonical/discovery URLs, and omits redundant blue-coupe PNG masters. This is a repository packaging helper, not a required website build.
- `.openai/hosting.json` preserves the existing Site identity and points hosting to `dist/`.
- The public production domain is https://bubblelaneautospa.com; https://www.bubblelaneautospa.com also serves the site. The platform URL remains https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site. Public access and existing domain bindings are preserved.

The portable website needs an ordinary static web host. It does not need npm installation, a framework build, a runtime CDN, a paid 3D platform or an application server. Serve it over HTTP/HTTPS for reliable canvas, font and form-submission behavior; opening local files directly is not the supported preview method.

For a local preview, serve the portable directory with an existing static server, for example `python3 -m http.server 8000 --directory site`, then visit `http://localhost:8000/`. Production hosting should use HTTPS. External directions links open Google Maps; phone/email actions use the visitor’s device apps.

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
| Menu data/arithmetic, scene navigation, rinse and photo controls | `site/assets/site.js` |
| Illustrative 3D model and rotation | `site/assets/hero-3d.js` |
| Privacy and contact behavior description | `site/privacy.html` |
| Canonical-domain discovery | `site/sitemap.xml`, `site/robots.txt` |

When prices change, update both the menu data in `site.js` and the quote map in `request-flow.js`, plus initial HTML, request options, comparison defaults, structured data and the no-JavaScript menu. Preserve the non-member/full-service fee rule and quote-only distinctions. The CSS layers are loaded in the order shown in `index.html`; final layout, bubbles and booking styles follow the earlier layers.

## Quality and motion improvements

The optional 3D scene initializes on demand and reuses static geometry matrices; WebGL recovery restores the viewing angle. Hero pointer movement is limited to one update per display frame. Rinse progress is measured from a small sample instead of reading the full canvas repeatedly. Decorative pause controls cover bubbles, the sheen and the scroll indicator, and the sheen stops when its studio is offscreen.

Phone layouts preserve footer clearance above the bottom action bar, safe-area padding and usable control sizes. Booking grids can shrink without horizontal overflow, and photo dialogs fit complete images and captions in landscape viewports.

## Verification performed

- JavaScript syntax and structural HTML/local-asset checks.
- Desktop and 390px-wide phone-layout inspection, including package/size selection, menu navigation, the optional studio and request flow.
- Gold SUV $54.98 carried from the menu into the request estimate; exact fee logic retained for other service classes.
- A 3D renderer mount and the decorative-motion pause behavior exercised in the review browser.
- Focused automated checks cover menu/date logic, direct-submission payloads, accepted/rejected responses, network failures and timeouts. Browser checks distinguish provider acceptance from verified inbox delivery.
- Four customer photographs checked byte-for-byte against the retained source version.

Two clearly labeled website setup tests were submitted during verification. The real provider returned HTTP success with `success: "false"` and an explicit form-activation message confirming an activation email was sent. The UI correctly displayed an unavailable/call message and did not show a successful booking. Receipt layout and reopen/reset behavior were separately exercised with a temporary mocked response; that mock is not part of the release. No customer reservation or payment was created. Owner activation and actual inbox delivery remain unverified until the business owner activates the form.

## Design context

The final design combines the supplied cinematic automotive reference, Bubble Lane’s logos/service board, and competitor-informed clarity around prices, service choice, location and contact. Earlier large guide sections were intentionally condensed in the current implementation.

Research references included official pages for WashU Villa Park, Richie’s, Jet Brite Addison, Tommy’s Lombard and Prime Detailing. Their navigation and service-presentation patterns informed the work; competitor imagery, reviews, commercial terms and copy were not reused. Staff-performed interior care is not claimed to be exclusive in the area.

Live calendar reservations, membership billing/management, review display and gift-card sales remain separate integrations and are not enabled in this release.
