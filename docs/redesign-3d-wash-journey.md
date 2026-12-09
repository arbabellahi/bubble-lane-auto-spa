# "Electric Wash": the 3D wash journey (December 2026)

Branch `redesign/3d-wash-journey`, built on the December rebuild (`docs/redesign-2026-12.md`,
live as Sites version 61).

## What the owner asked for

The rebuilt site was clear but plain. The brief for this pass: make it look 3D and fun to
explore, bring back the rotating-car idea from the earlier site and do it better, use bolder
colour, keep prices and booking obvious with little text, use big pictures with markers on
them, keep the SEO work, and leave visitors impressed. References: sonywalkman.aiziza.com (one
object carried through a pinned scroll story) and weareadaptive.com (bold type, stacked layers,
giant footer wordmark).

## What changed

**Home page**

- The page opens on one 3D car on a wash turntable. Scrolling takes the same car through six
  stops; the copy for each stop swaps beside it (under it on phones):

  | Stop | What the car does | What the visitor reads |
  | --- | --- | --- |
  | Start | Clean, slowly turning | Headline, open-now line, Request a time, See prices |
  | 01 Express | Gets dusty, then covered in foam, then rinsed | From price, Basic and Ultimate, directions |
  | 02 Inside & Out | Door swings up, camera looks into the cabin | From price, Silver, Gold, Diamond |
  | 03 Hand wash & detail | Close on the paint | Hand Wash and Full Detail starting prices |
  | 04 Specialty | Hood opens | Headlights, engine bay, tint, paint correction |
  | 05 Monthly passes | Pulls back, bubbles rise | From price per month, compare passes |

- Yellow pins follow parts of the car and carry the service and its price (roof, wheels, dash,
  mats, seats, paint, headlights, engine, glass). They repeat prices that are also in the
  text, so they are hidden from assistive tech.
- Each stop has its own backdrop colour (blue, cyan, violet, teal, magenta, blue).
- The car can be dragged to spin. A Pause motion button stops the idle movement.
- Below the journey: a price board (Inside & Out as a stack of three layers you can tap,
  Express, Full Detail, hand wash, first-visit offer), the monthly passes band, specialty
  work, the customer photo gallery, Google reviews, questions, and "Find the blue building"
  with numbered markers on the shop photo.

**Every page**

- New palette and type: midnight navy, the building's blue, foam cyan, price-sign yellow;
  Bricolage Grotesque for headlines, Inter for text. Service pages, the 404 page and the
  request dialog use the same system. Their content is unchanged apart from two fixes
  (Express page no longer reads "Open Closed now"; hero buttons use the primary style).
- Footer: giant wordmark, a Credits link and the note that the 3D car is an illustration.
- Default opening hours now close on Monday (was Tuesday), matching the owner's confirmed
  hours and the saved settings on the live site. Saved settings still take priority.

## How it behaves when 3D is not available

The page HTML always contains all six chapters with their prices, buttons and links.

| Situation | What the visitor gets |
| --- | --- |
| Normal | Pinned stage with the live 3D car |
| Model or engine still loading, WebGL missing, data saver on | Pinned stage with a still image per stop |
| Reduced motion, a window shorter than 500 px (540 px on wide screens), old browsers, the journey script failing | A plain column: each chapter with a still image. The 3D files are not downloaded |
| No scripts | The same plain column |

The layout is chosen in the page head before first paint (`canonical-domain.js`), so the page
does not jump when the journey starts.

## Performance budget

| File | Size | When it loads |
| --- | --- | --- |
| `bl.css` | 69 KB (14 KB compressed) | With the page |
| `bl.js` + `bl-journey.js` | 23 KB (8 KB compressed) | With the page, deferred |
| First still (`wash/wide-0` or `tall-0`) | about 50 to 75 KB | With the page, preloaded |
| `bl3d.js` (three.js inside) | 653 KB (168 KB compressed) | After the page is idle |
| `models/car.glb` | 1.2 MB | After the engine |
| Bricolage Grotesque (variable) | 64 KB | With the page, preloaded |

The engine renders only while the journey is on screen and the tab is visible, caps pixel
density (2 on desktop, 1.5 on phones), lowers it if frames are slow, and uses fewer foam and
bubble pieces on phones.

## Security and licences

- The content security policy is unchanged (`script-src 'self'`). The engine uses no `eval`,
  no workers and no WebAssembly, and loads nothing from other sites. Tests check this.
- The car is the Khronos "Car Concept" sample (model and textures by Eric Chadwick, © 2024
  Darmstadt Graphics Group GmbH, CC BY 4.0), with the logos removed, simplified and
  recoloured. Credit: `/privacy#credits` and `site/assets/models/LICENSE.txt`.
- Bricolage Grotesque and Inter: SIL Open Font License. three.js and meshoptimizer: MIT.
- The car is described on the site as an illustration. Customer results are shown only with
  real photos, as before.

## Verification

Run against a local build with local test data. Nothing below touched the live site.

- `npm test`: 151 tests pass, including new tests for the scroll mapping, pin placement,
  layout choice, hidden stops, pin prices following the saved settings, the engine bundle
  (no code generation, no workers, no remote files), the model (no third-party logos) and
  the credits.
- `npm run lint`: no errors. `npm run build` and `scripts/verify-build.mjs` pass; the build
  check now also fetches the engine, model, journey script and stills from the built site.
- Rendered and reviewed at 1440×900, 1280×680, 1024×1366, 820×1180, 390×760 and 375×553
  (pinned journey, all six stops) and 844×390 (plain column), plus the reduced-motion version.
  No console errors.
- axe WCAG 2.1 A/AA scan of every public page and the open request dialog, phone and
  desktop: no violations. Internal links: 44 checked, all resolve (the only miss is the
  deliberate missing page used to test the 404).
- Three booking journeys in a browser (phone from the Inside & Out page, desktop from the
  detailing page, phone from the new home page price board) with source tags: each reached
  "Request received", and the saved rows carry the service, size, estimate and source.

**Not verified**

- Frame rate on real phones and laptops. The 3D was rendered here with a software renderer,
  which shows that it works and how it looks, not how fast it is on a GPU.
- Safari on iPhone and Mac, and Firefox. Checks ran in Chromium only.
- Anything that depends on the live site's saved settings, photos or email delivery.

## Release

Published as Sites version 62 (commit `45dc51e`) on 2026-12-08 (Chicago time) with the Sites
helper from the owner's Mac: 151 tests, build and build check passed, deployment succeeded.

Live checks after publishing (https://bubblelaneautospa.com):

- Home page, all eight service pages and the privacy page return 200; the missing-page test returns 404.
- The engine, model, journey script, stills and fonts are served from the site; the security
  policy header is unchanged.
- In a browser at desktop and phone size the journey reached the live 3D state, pins showed
  live prices, the gallery loaded the owner's photos, the open-now line and Monday closure
  were correct, and the request form opened from the price board and reached the contact
  step with the right service, size and estimate. No request was sent.

Rollback: Sites version 61 (commit `9805267`).
