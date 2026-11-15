# Bubble Lane Auto Spa

The final website combines Bubble Lane’s bright blue service-board identity with the existing cinematic blue coupe. It is a shorter, responsive customer journey: an opening car story, clear service prices, real customer results, compact monthly/fleet options, and location details with a short FAQ. All required website files are static and self-hosted.

## Current experience

- **Brand and motion:** white, navy, bright blue, cyan and lime surfaces; bold italic headings; the supplied round logo and the exact brand region from the user’s service board. The original logo files remain unchanged in the assets.
- **Cinematic opening:** the existing blue-coupe shine, foam-wash and detail scenes respond to scrolling or direct scene selection. These are labeled illustrations, separate from the real customer gallery.
- **Code-drawn glass bubbles:** responsive CSS/JavaScript bubbles add depth and gentle motion on desktop and phones. No new image generation is needed for the bubbles. The pause control, reduced-motion preference, offscreen state and hidden-page state stop their animation.
- **Prices first:** service-category tabs and package buttons show the selected price and a short benefit summary. Full inclusions, the comparison table and add-ons are available on demand. Vehicle-size pricing remains visible beside the selected package.
- **Optional car studio:** the existing foam-rinse demonstration and rotatable illustrative 3D coupe remain available. The studio is an expandable section on smaller screens so prices appear first. Rotation has buttons as well as pointer/touch controls.
- **Real results:** the front/rear before-and-after gallery retains four untouched customer photos, complete frames and links to the originals.
- **One request flow:** three steps collect service/vehicle, a preferred date and time window, and contact details. The final step opens the customer’s email app or copies the request for them to send.

The earlier separate service finder, long introduction, detail feature, monthly section, fleet section and first-visit guide have been consolidated. They are not additional large sections in the current design.

## Business details and approved menu

| Item | Current value |
| --- | --- |
| Business | Bubble Lane Auto Spa LLC |
| Address | 731 Addison Road, Addison, IL 60101 |
| Telephone | (224) 323-6938 |
| Email | info@bubblelaneautospa.com |
| Regular hours | Monday–Saturday, 9am–5pm; Sunday closed |
| Business domain | https://bubblelaneautospa.com — not connected by this update |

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

`site/assets/request-flow.js` owns the three-step request dialog. It carries the selected service and applicable vehicle-size estimate into the request, updates the review when choices change, and preserves entered customer details when the dialog closes and reopens. Preferred dates are optional; validation uses America/Chicago, rejects past dates and Sundays, and treats time windows as preferences only.

The final action uses `mailto:` to prepare a message to info@bubblelaneautospa.com. **The customer must send that message in their own email app.** The copy alternative uses the clipboard when available and otherwise reveals selectable request text. The request is not automatically sent, submitted to a website database, or treated as a reservation. There are no online payments, customer accounts, calendar integrations or confirmed booking slots. The team confirms the time, scope and final quote.

A working customer email app or the copy/call alternatives are needed for contact. Email delivery, inbox receipt and appointment confirmation are not verified or guaranteed by the website.

## Source, hosting and portable release

- `site/` is the complete portable website, with business-domain canonical and discovery URLs.
- `releases/START_HERE.txt` contains the upload and operating instructions included in the portable ZIP.
- `releases/Bubble_Lane_Website_Ready_To_Upload.zip` is the packaged release produced by the owner’s release workflow.
- `python3 build_preview.py` copies the portable source to `dist/`, adjusts canonical/discovery URLs for the existing private review origin, and omits redundant blue-coupe PNG masters. This is a repository packaging helper, not a required website build.
- `.openai/hosting.json` preserves the existing Site identity and points hosting to `dist/`.
- The review URL is https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site. Its owner-private audience is preserved. The business domain has not been attached or connected by this update.

The portable website needs an ordinary static web host. It does not need npm installation, a framework build, a runtime CDN, a paid 3D platform or an application server. Serve it over HTTP/HTTPS for reliable canvas, font and clipboard behavior; opening local files directly is not the supported preview method.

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

## Verification performed

- JavaScript syntax and structural HTML/local-asset checks.
- Desktop and 390px-wide phone-layout inspection, including package/size selection, menu navigation, the optional studio and request flow.
- Gold SUV $54.98 carried from the menu into the request estimate; exact fee logic retained for other service classes.
- A 3D renderer mount and the decorative-motion pause behavior exercised in the review browser.
- 53 local assertions covering request price/date logic and generated request/mailto content.
- Four customer photographs checked byte-for-byte against the retained source version.

No customer email was sent, no live calendar reservation was made, and no payment was collected during verification.

## Design context

The final design combines the supplied cinematic automotive reference, Bubble Lane’s logos/service board, and competitor-informed clarity around prices, service choice, location and contact. Earlier large guide sections were intentionally condensed in the current implementation.

Research references included official pages for WashU Villa Park, Richie’s, Jet Brite Addison, Tommy’s Lombard and Prime Detailing. Their navigation and service-presentation patterns informed the work; competitor imagery, reviews, commercial terms and copy were not reused. Staff-performed interior care is not claimed to be exclusive in the area.

Future direct message delivery, live booking, membership billing/management, review display or gift-card sales would require verified destinations and operational setup. Those integrations are not enabled in this release.
