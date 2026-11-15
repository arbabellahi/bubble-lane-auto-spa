# Bubble Lane Auto Spa

A portable, buildless website with cinematic blue-car artwork, the supplied logos, a service menu, an interactive rinse demonstration, a rotatable illustrative 3D coupe, unchanged customer photographs, and contact actions.

## Source and hosted copy

- `site/` is the portable website source for `https://bubblelaneautospa.com`.
- `python3 build_preview.py` produces `dist/` for the existing private Sites review origin.
- `.openai/hosting.json` retains the existing Site identity and points to `dist/`.
- No runtime CDN, framework, account database, payment collection or third-party 3D service is required.

## Behavior

The hero changes scene as the visitor scrolls. Its three scene buttons also work directly. Reduced-motion visitors get a single-height hero and can select scenes manually; the motion button pauses decorative effects. The 3D viewer renders on demand and stops while hidden or offscreen.

The menu calculates prices in integer cents. Silver, Gold and Diamond have sedan base prices and non-member supplements of $4.99 for SUVs/crossovers or $9.99 for three-row vehicles, pickups and vans. Express prices do not acquire those supplements. Full-detail starting prices and hand-wash quotes are not calculated as fixed services.

The request dialog prepares an email using `mailto:`. The visitor must send it in their email app. The site does not send, store or confirm appointments automatically.

## Content and assets

The menu follows `09_Main_Menu_and_Disclosures_24x36_Print.pdf`, final October 31, 2026, and the November 14 launch guide. Customer contact information is (224) 323-6938, info@bubblelaneautospa.com, 731 Addison Road, Addison, IL 60101. Hours are Monday–Saturday 9am–5pm, closed Sunday. Monthly passes are presented as an inquiry.

`assets/front-before.jpg`, `front-after.jpg`, `rear-before.jpg`, and `rear-after.jpg` are unchanged customer photographs. Their frames are displayed intact; front/rear viewpoints can be selected and individual originals opened. The two supplied logos are unchanged JPEG files. Blue studio coupe scenes are generated illustrations, labeled separately from actual customer work. A polishing scene is illustrative and does not imply paint correction is included in a package.

High-resolution PNG artwork masters remain in source. WebP versions are used on the page, and the private build omits the redundant PNG masters. The generated coupe artwork was created with built-in ImageGen from the approved blue/cyan studio concept. The GL/WebGL artwork is an original code-generated illustrative model.

## Updating

- Package data and price arithmetic: `site/assets/site.js`, in `packages` and `categoryOptions`; keep the service-price map in `site/assets/request-flow.js` aligned.
- Keep static initial content, structured data, and the no-JavaScript menu in `site/index.html` consistent when pricing changes.
- Design and responsive rules: `site/assets/site.css`.
- 3D model and orbit controls: `site/assets/hero-3d.js`.
- Business metadata, contact links, hours, canonical URLs: `site/index.html` and `site/privacy.html`.
- Domain discovery: `site/sitemap.xml`, `site/robots.txt`.

## Verification performed

JavaScript syntax checks; desktop and 390px frame browser inspection; package/size arithmetic; express-fee exclusion; category switching; rinse-all/reset; 3D mount and rotation; mobile navigation; quote preselection/open/close; before/after photo switching; local asset checks. The 3D software compatibility renderer was exercised in the review browser. No customer request was sent during verification.

Public launch requires connecting the business domain or uploading `site/` to the chosen static host. The existing review Site remains owner-private.

## Competitor-informed improvements — November 14, 2026

The existing cinematic identity is retained. The customer journey now includes a three-path service guide, explicit staff-performed interior care, an early address/hours strip, an expandable Silver/Gold/Diamond comparison with synchronized vehicle prices, a first-visit explanation, and a dealer/fleet inquiry section. On phones, package details precede the optional illustrated car studio.

`assets/customer-guide.css` contains the additional responsive styles. `assets/request-flow.js` owns request state, estimates and copying; `site.js` owns the visual menu, comparison and photo dialogs. The request carries the applicable selected vehicle class and menu estimate, distinguishes quoted services, clears stale status, and offers a clipboard/manual-copy alternative. No request is sent automatically, and no appointment is confirmed online.

Research used official location/service pages: WashU Villa Park (https://www.washucarwash.com/locations/illinois/villa-park/), Richie’s (https://www.richiescarwash.net/), Jet Brite Addison (https://jetbrite.zipscarwash.com/locations/il/addison/625-w-lake-st), Tommy’s Lombard (https://tommys-express.com/locations/il99/) and Prime Detailing (https://www.primedetailingllc.com/book-online). Their clear package/visit paths informed the structure; their text, commercial terms, reviews and imagery were not copied. Staff interior service is not claimed to be exclusive locally.

Additional verification: desktop and 390px frame inspection; service-guide selection; synchronized menu/comparison prices; Silver SUV $39.98, Gold SUV $54.98, Diamond large vehicle $79.98; full-detail and fleet requests remain quotes; request-copy contents and close controls; phone table scrolling without page overflow. No customer message was sent.

Future business integrations require verified destinations and operational setup: direct request delivery, appointment capacity, membership billing/management, authentic review display, gift-card sales and redemption.
