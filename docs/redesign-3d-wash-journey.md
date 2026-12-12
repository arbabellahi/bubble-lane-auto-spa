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

- Aqua pins follow parts of the car and name what is cleaned there (wheels, dash, mats, seats,
  paint, headlights, engine, glass). Prices stay in the list beside the car. The pins repeat
  what the text says, so they are hidden from assistive tech.
- Each stop has its own shade of blue behind the car.
- The car can be dragged to spin. A Pause motion button stops the idle movement.
- Below the journey: a price board (Inside & Out as a stack of three layers you can tap,
  Express, Full Detail, hand wash, first-visit offer), the monthly passes band, specialty
  work, the customer photo gallery, Google reviews, questions, and "Find the blue building"
  with numbered markers on the shop photo.

**Every page**

- Palette and type: the logo's navy, ocean blue, aqua, white and silver, with yellow kept for
  prices (like the $9.99 sign on the building; replaced by the brand's neon green in version 67); Bricolage Grotesque for headlines, Inter for
  text. Service pages, the 404 page and the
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
| Reduced motion, a window shorter than 530 px (560 px on wide screens), old browsers, the journey script failing | A plain column: each chapter with a still image. The 3D files are not downloaded |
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

## Polish pass after owner review (version 63 candidate)

Version 62 went live with rainbow headline gradients, purple and magenta scenes and yellow
buttons. The owner's review asked to keep the blue car, the bold prices and the light package
selector, and to pull the rest back to the Bubble Lane look.

**Look**

- One palette from the logo and the building: deep navy, ocean blue, aqua, white, silver.
  Headlines are white with one accent in the aqua-to-blue of LANE. Buttons are aqua on dark
  bands and ocean blue on light ones. Yellow appears only on prices, offer codes and review
  stars. No purple, pink or rainbow gradients remain.
- The header wordmark was compared with the sign artwork: white BUBBLE, LANE in the same aqua
  to blue, white AUTO SPA. It is unchanged.

**3D scene**

- Suds are now a thin white film drawn in the paint shader, in uneven patches that follow the
  hood, roof and glass, with small bubbles sitting on it. They arrive from the top down and
  slide off in the rinse. The large foam balls are gone.
- A dirty car shows tan road grime in patches, heavier low on the body, instead of a flat
  tint that turned the blue paint lavender.
- One slim aqua ring just outside the car replaces the wide orbit lines. A navy scrim sits
  under the copy, so the ring, bubbles and glow never cross prices, hours or links.
- Studio reflections use brand colours only. Each tyre has a contact shadow. Antialiasing is
  on for phones as well.

**Layout and paths**

- Phones: the car sits in a compact band under the header and the location, headline and both
  buttons follow straight after it. At 360×640 and 390×664 the whole first stop, including
  Directions and the phone number, is on the first screen. The pause control is a small icon.
- One primary action per stop: Express → Get directions; Inside & Out → Compare packages;
  detailing → Request a time; specialty → View services (with Request a quote as a text
  link); passes → Compare passes.
- The home page no longer offers "Request Gold" before a package is chosen. In the selector
  all three layers and their labels are buttons, the price follows the chosen vehicle size,
  and the request carries the chosen package and size.
- Rubber-mat wash shows "Included with Gold" (or Diamond) in the add-on list when that
  package is selected.
- Monthly passes: each price sits next to its own benefit (exterior passes: unlimited tunnel
  washes, up to one a day; Inside & Out passes: four visits a month).
- Real customer photos sit in the Express and Full Detail price cards, and the headlight
  before and after sits with the specialty services.

**Prices and inclusions checked**

Every price on the pages, in the request form and in the structured data is read from the
saved business settings. On 2026-12-09 the live saved settings matched the built-in defaults
for every service, add-on and offer:

| Item | Shown as | Source |
| --- | --- | --- |
| Basic / Ultimate Express | $9.99 / $19.99 | Saved settings. The building sign in the shop photo also reads "$9.99 Express Wash" |
| Ultimate Express and Silver include hand-dried windows | Yes | Confirmed by the owner on 2026-12-09 ("hand dry windows in both"); the site said "hand towel dry" until version 64 |
| Silver / Gold / Diamond | $34.99 / $49.99 / $69.99, +$4.99 SUV, +$9.99 3-row | Saved settings |
| Full Detail | from $249.99 | Saved settings |
| Hand Wash / Premium Hand Wash | from $39.99 / $59.99 total | Saved settings |
| Headlights | Mini polish $49.99, full restoration $59.99, both lenses | Saved settings; confirmed by the owner on 2026-12-09 |
| Window tint | Standard film from $349; ceramic tint starting at $549 | Owner on 2026-12-09 (was $299 / $499). Version 64 moves saved settings that still hold the old defaults |
| Engine-bay cleaning | from $29.99 as a wash add-on | Saved settings |
| Exterior passes | Basic $19.99, Ultimate $34.99 a month | Saved settings |
| Inside & Out passes | Silver $89.99, Gold $129.99, Diamond $179.99 a month | Saved settings |
| BUBBLE10 / BUBBLE20 | 10% first visit / 20% first month | Saved settings |

No conflicting records were found. Signs other than the one visible in the shop photo could
not be checked from here.

**Checks for this pass** (local build, local test data)

- `npm test`: 153 tests pass. `npm run lint`: no errors. Build and `scripts/verify-build.mjs` pass.
- axe WCAG 2.1 A/AA on every public page and the open request dialog, phone and desktop: no
  violations. 44 internal links resolve.
- Rendered and reviewed at 360×640, 390×664, 390×760, 768×1024 and 1440×900, all six stops,
  plus the reduced-motion version. No console errors and no sideways overflow.
- First screen at 360×640 and 390×664: headline, Request a time, See prices, Directions and the
  phone number are all visible without scrolling.
- Phone: the pause control toggles, a vertical swipe that starts on the car scrolls the page,
  and the menu opens with every link.
- Booking journeys in a browser, including Diamond for an SUV chosen in the new selector from a
  tagged home-page visit: each reached "Request received" and the saved row carries the
  package, vehicle size, estimate and source tags.

Still not verified: frame rate on real devices, Safari and Firefox, and signs at the shop other
than the $9.99 Express sign in the photo.

### Pre-release review (after the owner said "publish")

An independent review of the polish pass found defects before anything was published. Fixed:

- Phone button rows cut off on shorter phones; the first stop sitting under the header on laptops.
- Links straight to a stop (`/#stop-3`) no longer shift the copy: the pinned copy layer clips
  without becoming a scroll container.
- A phone toolbar sliding in or out no longer flips the page between the pinned journey and the
  plain column (decided from the small-viewport height).
- If the browser drops the graphics context, or the model fails to load, the stills take over
  and the Pause button and pins hide; they return when the context is restored.
- Pause holds the wheels and bubbles as well as the turntable.
- Stills fill the stage, so they no longer show as a box with side edges.
- Every stop, navigation link, hero sentence and pass price follows the services that are
  switched on; nothing reads "Unavailable", including the search description. The detailing
  stop keeps a request button when Full Detail is off.
- Pass cards use group names ("Exterior passes", "Inside & Out passes") with the group's lowest
  price, and list a plan's price only when that plan is on.
- On wide screens the pinned journey now needs a window at least 560 px tall (was 540), so the
  Pause control never overlaps a button; a soft dark patch keeps the floor ring out of the pass
  prices.

A last layout pass at more window sizes added: two pins a stop on phones (so labels never cover
each other), compact copy on narrow phones up to 700 px tall and on wide windows up to 640 px
tall, the desktop navigation switching to the menu below 1120 px (it wrapped onto two lines
between 1061 and about 1110), a stronger scrim under the copy when stills stand in on phones,
and no download of the 3D engine while the window is too short for the pinned journey.

Checked again afterwards: 155 tests, lint, build check, accessibility scan (no violations),
every stop at 19 window sizes from 320x650 to 1920x1080 (all buttons visible and clickable, no
sideways scrolling), direct links, the live 3D scene with context loss and recovery, and three
test bookings on the local copy with test data.


## Owner answers and request cleanup (version 64 candidate)

The owner answered the open questions on 2026-12-09:

- **Hand-dried windows.** Ultimate Express and Silver (so Gold and Diamond too) include windows
  dried by hand. "Hand towel dry" suggested the whole car, so every page, the request form, the
  passes page, the scrolling strip and the README now say "hand-dried windows".
- **Headlights** stay $49.99 for the polish and $59.99 for the full restoration, both lenses.
- **Tint** is standard film from $349 and ceramic from $549. The defaults changed and the saved
  settings version moved to 8. Saved settings that still hold the old defaults ($299 / $499)
  move to the new prices; a different price the owner set is kept. The first read after the
  release saves the updated menu once as a new revision ("Website update: tint from $349,
  ceramic tint from $549" in the dashboard's change history), so a dashboard tab or request form
  opened before the release gets the usual "reload" answer instead of saving or quoting $299.
  A settings save from a page loaded before the release is refused with "The price list was
  updated. Reload to review it before saving." even if it is the first request after the
  release. After a rollback and a roll-forward, a price saved in between is kept as saved.
- Structured data now gives starting prices (Full Detail, Hand Wash, Engine Wash, Window Tint)
  as a minimum price, as the pages do. The tint page's ceramic sentence and the Premium Hand
  Wash line on the home page (it wrongly said "spray sealant") were corrected, and the README
  now says Monday closed.

**Clearing old requests.** The owner asked to clear every old request from the dashboard and
leave one fresh test. The dashboard can only mark requests contacted, booked, done or lost, so
version 64 runs a one-time cleanup in `server/bookings.ts`:

- It runs the first time the owner's own dashboard (a same-origin request) lists requests after
  the release; a manager's view, a cross-site request or a rejected page request never run it.
- It removes requests received before `OLD_REQUESTS_CUTOFF`, which is set to a time that had
  already passed when the release was built. A test fails if it is in the future, so a request
  made after the release can never be removed, however late the dashboard is first opened.
- Requests from the two hours before that first load are kept as well, because the hourly
  Gmail check may not have sent their alert yet; they stay in the dashboard as usual.
- One database transaction stores a marker (`requests_cleared_2026_12_09` in `settings`) with
  the cutoff, the time and the number removed, and deletes the rows. Only the run that stored
  the marker may delete, so two first loads at once remove the rows once. If the database
  refuses, the dashboard still loads and the next load tries again.
- It only runs in the three days after the cutoff, so a database restored from a backup later
  is not cleared again. To restore within those three days, re-insert the
  `requests_cleared_2026_12_09` row in `settings` before anyone opens the dashboard.
- A dashboard tab opened earlier reloads the list if it acts on a request that was removed.

After publishing, one clearly labelled test request is sent through the live form.

## Moving banner and first-time visitor pass (version 66 candidate)

Version 65 (published from the Sites editor on 2026-12-09) changed the address to
**731 S Addison Road** everywhere; it was merged first and the page generators updated so a
regenerated page keeps it.

The owner asked for the word banner to move on its own "like a moving banner" and for a visual,
marketing and clarity clean-up for first-time visitors. An independent first-time-visitor audit
(phone and desktop, scrolling top to bottom) found that the hero showed no price, nothing said
Express needs no appointment until the first stop, the 10% first-visit offer sat about 11 phone
screens down, every service was listed two or three times (the home page was about 19 phone
screens), and there were too many button labels and background styles.

What changed:

- **Banner:** moves continuously (seamless loop), pauses on hover, has a pause button for
  keyboard and touch users, stops with the journey's Pause motion, and stays still for reduced
  motion. It no longer depends on scrolling.
- **Hero:** a yellow "Express from $9.99" tag with "No appointment. Just drive in.", the owner's
  two buttons (Request a time, See prices), a Get directions button, the opening status, and a
  BUBBLE10 chip linking to the offer terms. On the smallest phones and short wide windows the
  chip gives way so the car and the buttons stay in view.
- **Order below the journey:** banner, then "Find the blue building" (storefront photo, address,
  hours, directions) and the three Google reviews, then one price board, the Inside & Out
  selector, our work and questions. The passes band, the specialty section and the separate
  Express, Full Detail, hand-wash and first-visit cards are gone from the home page; the service
  pages keep the detail. The phone page is about 3,000 px shorter.
- **Price board:** one sign-style board. Express is a yellow block like the sign on the building
  (Get directions); Inside & Out (Compare packages); hand wash and Full Detail, monthly passes and
  specialty work, with whole-dollar starting prices ("$349"). Rows you request open the form with
  that service chosen. BUBBLE10 (with the Gold example: $44.99 instead of $49.99) and BUBBLE20 sit
  under the board with their terms; the December Gold gift banner follows.
- **Consistency:** the menu reads Express · Inside & Out · Detailing · Passes · Prices · Visit
  ("Our work" moved to the footer); the phone bar is call, Directions, Request a time; button
  labels are Get directions, Request a time, Request a quote, Compare packages and Compare
  passes; one navy for every dark section and the footer, a solid header, navy prices on light
  backgrounds, yellow for price tags.
- **Inside & Out:** the owner confirmed on 2026-12-10 that Inside & Out takes drive-ins as well as
  requests. Stop 2, the price board, the home FAQ and the Inside & Out page now say "Drive in or
  request"; hand washes, Full Detail and specialty work stay by request.
- **Clarity fixes:** stop 3 says "By request"; the detailing tag no
  longer wraps; package cards stack on phones instead of scrolling sideways; the pass calculator
  line stays on one line; a soft halo keeps chapter text readable over the car on wide screens;
  the FAQ is two columns on wide screens with "Do I need an appointment?" open.

Checked: 166 tests, lint, build check, accessibility scan (no violations), link check, every
journey stop at 19 window sizes and short wide windows, and three test bookings on the local copy
with test data.

## Brand colours (version 67 candidate)

The owner asked on 2026-12-10 to use the neon green brand colour instead of yellow and ocean
blue as the signature blue. The colours come from the business's own material:

| Token | Value | Source |
| --- | --- | --- |
| `--lime` (replaces `--yellow` #F4EA17) | #C6F219 | The owner's campaign graphics (`LIME` in the carousel scripts); the "$9.99 Express Wash" panel on the building is the same yellow-green |
| `--blue` (was royal #0F5FE0) | #0077CC | Sampled from the painted blue building in the storefront photo |
| Small blue text on light backgrounds | #006AB4 | #0077CC measures 4.28:1 on the light background, so small text uses a deeper ocean blue (about 5.1:1); buttons and large headlines keep #0077CC (4.65:1 with white) |
| Navy and aqua | unchanged | Match the campaign navy and cyan |

Every price tag, the Express block on the price board, prices on dark backgrounds, offer codes,
review stars and the request form's price now use the neon green with navy text. Buttons, links
and headline accents on light backgrounds, glows and the passes band use ocean blue. The Gold
layer of the Inside & Out selector stays gold because it stands for the Gold package. The 3D car
is repainted ocean blue (#0077CC, was #1247FF) with neon green brake calipers (were yellow); the
18 journey stills were re-rendered (same sizes and format, about the same weight), and the asset
version moved to 2026-12-d so browsers fetch the new stills, styles and 3D files. The find-us
legend and the storefront photo's description now call the sign neon green.

## Express wash inclusions (version 68 candidate)

The owner said on 2026-12-11: "9.99 has presoak scrub but no tire scrub, and only windows hand
dry" and "19.99 is hand towl dry full car and tire shine, and tire and car pre scrub before
tunnel run". Basic Express now lists hand-dried windows. Ultimate Express drops "hand-dried
windows" and lists the tire pre-scrub, a full hand towel dry and tire shine. This reverses the
version 64 reading of the 2026-12-09 answer for Ultimate. Underbody wash, triple foam and wheel
cleaning stay. Changed: both home price lists, the Express and passes pages, the request summary
in `request-flow.js`, the README menu table and the home-page test. Prices, codes, hours and
layout are unchanged. The Silver, Gold and Diamond lists still say "hand-dried windows and door
jambs" and the word banner still says "Hand-dried windows"; both stay true.

## Audit fixes from the December 11 review (version 69 candidate)

The owner sent `Bubble-Lane-Claude-Fixes-v68.zip`, an outside audit with a patch built on
`96e95d3`. The patch was read in full before use and is kept as received on the
`review/v68-audit-patch` branch (`56b63fc`); its optional `verify-review-worker.mjs` was not
run (the repository's own tests, build check and a local preview were used instead).

Applied:

- **Same-day time windows.** On today's date a window disappears once it ends (Chicago time), and
  after closing the date asks for a future open day. The server rejects a new request for an
  ended window with the code `window-ended`, and the form returns to the time step with the
  visitor's details kept. A retry of an already saved request still returns its reference.
- **Staff weather closure.** When the team sets "Closed for weather", the hero status, the
  journey labels, the price board, the Express page and the visit legend all say closed, the
  drive-in invitations and the weather suggestion hide, and "Call for reopening" replaces
  "Get directions" in the hero and on the Express page. A known closure survives a brief
  network failure and ends when the team reopens or at closing time. The open/closed line now
  refreshes every 30 seconds and when the page regains focus.
- **Weather suggestion link.** "See wash offers" pointed at `/#first-visit-offer`, which the
  version 66 page no longer had. It now opens `/#offer`, or `/#prices` when both offers are off;
  an anchor keeps old `#first-visit-offer` links working. Direct jumps to the board or the
  offers show them at once instead of waiting for the fade-in.
- **Engine-bay cleaning.** The engine page no longer preselects Silver. The form opens with
  "Choose your base wash" and lists every wash that can take engine cleaning, now including
  Basic Express (from $39.98 with engine cleaning) and Ultimate Express (from $49.98). The
  estimate appears once a base is chosen and the inspection acknowledgment stays required.
  Without engine cleaning, Express stays a drive-in visit.
- **Paint correction.** One-step and two-step have their own rows, each opening its own request
  with its own starting price, so switching one off can no longer remove the other's link.
- **Hero.** "Get directions" is the main button, matching "No appointment. Just drive in.";
  "See prices" stays, and "Request detailing" (Full Detail) replaces the directions link under
  the buttons. "Request a time" stays in the header and the phone bar.
- **Mat wash.** The Inside & Out add-ons read "Rubber-mat wash with Silver · $4.99", with
  "Included with Gold and Diamond" underneath.

Changed from the patch: the paint rows use the board's whole-dollar "from" style (a quote-only price
reads "Quote"); the mat-wash line keeps the price column short so it fits a 320px phone; closure
notes inside a sentence stay inline; the request form avoids optional chaining (older Safari),
keeps the estimate guard, and opens a general request instead of doing nothing when no wash can
take engine cleaning; the changed scripts and styles get new version tags (the patch kept the
old ones, so returning visitors could have mixed old scripts with new pages).

Not done here: the audit's later ideas (reordering the first gallery tiles, grouping Full Detail
details at the button, tint-notes hints, measuring cold 3D loading on slow phones, and the old
DLC booking result, which depends on control of the former domain).

## Release

Published as Sites version 69 (commit `cc5cbe8`) on 2026-12-11 (Chicago time) with the Sites
helper from the owner's Mac, after the owner asked to deploy the audit fixes (the helper's tests,
build and build check passed; deployment succeeded). Version 68 (`b8e7954`), published from the
Mac after version 67, was merged first and is on GitHub as `sites-v68`.

Checks before publishing (local preview, isolated test data): 172 tests, lint (0 errors), build
check, accessibility scan of every page and the request form (no violations), internal links,
no sideways scrolling at 320 to 1280px, and browser journeys: the engine page opens with "Choose
your base wash" and Basic Express + engine from $39.98 / Ultimate from $49.98, acknowledgment
required; with the visitor's clock at Friday noon the morning window is gone, and the server
(after closing) rejected an afternoon request for today, which was not saved; after closing
the form asks for a future date; paint rows and "Request detailing" open their own requests; a
Gold SUV request carried $54.98; a simulated staff weather closure changed the hero, journey
labels, board, Express page and visit legend, and reopening restored them; the dry-weather
suggestion opens `/#offer`. Two local test requests were saved with their source tags.

Live checks after publishing: every public page returns 200 and the missing-page test 404; the
security policy header is unchanged; the pages load the new asset versions (`2026-12-e`, `49`);
the hero leads with Get directions; the board lists one-step ($499) and two-step ($999) paint
correction with matching structured data; in a browser at phone and desktop size the 3D car
renders, the paint row opens its request, today's date after closing asks for a future date,
the engine page opens the base-wash choice with Basic Express + engine from $39.98, and a direct
`/#prices` shows the board at once. No request was sent from the live site. The only console
message is Cloudflare's injected bot-check script being blocked by the site's security policy,
as on version 67.

Rollback: Sites version 68 (commit `b8e7954`).

### Version 68 release

Published as Sites version 68 (commit `b8e7954`) on 2026-12-11 with the Sites helper from the
owner's Mac, after the owner said "Yes, publish it" (166 tests, build and build check passed;
deployment succeeded). Only the express wash wording changed.

Live checks after publishing: the home price board and journey list, the Express page, the passes
page and `request-flow.js` serve the new wording and none of the old; the page catalog's prices,
hours, codes and services are unchanged; every public page returns 200, `/privacy.html` redirects
to `/privacy` and the missing-page test returns 404; at phone size the Express page shows both
cards with the new lines. As with version 67, the first request after the switch got the previous
passes page once; repeated requests returned the new one.

Rollback: Sites version 67 (commit `d363fbb`).

### Version 67 release

Published as Sites version 67 (commit `d363fbb`) on 2026-12-10 with the Sites helper from the
owner's Mac (166 tests, build and build check passed; deployment succeeded). The owner kept the
ocean blue car.

Live checks after publishing: every public page returns 200 and the missing-page test 404; the
security policy header is unchanged; the pages load the 2026-12-d assets (neon green and ocean blue
tokens, the re-rendered stills, "Neon green price sign"); in a browser at phone and desktop size
the 3D car renders ocean blue with neon green calipers, the banner moves and pauses, a price board
row opens the request form with that service (nothing was sent), and the gallery shows 18 photos,
with no errors. A request made in the first seconds after the switch got the previous version's
files once; repeated requests all returned the new ones.

Rollback: Sites version 66 (commit `7319771`).

### Version 66 release

Published as Sites version 66 (commit `7319771`) on 2026-12-10 with the Sites helper from the
owner's Mac, after syncing version 65 from the official source (build and build check passed;
166 tests passed before publishing).

Live checks after publishing (https://bubblelaneautospa.com):

- Every public page returns 200, the missing-page test 404; the security policy header is unchanged.
- The home page carries the new order (banner, find the blue building, reviews, price board, our
  work, questions), the Express price tag with "Just drive in", the BUBBLE10 chip, the menu led by
  Express, "731 S Addison Road" throughout, "Drive in or request" for Inside & Out, tint $349 /
  ceramic $549 on the board, and no "towel".
- In a browser at phone and desktop size: the 3D scene loads, the banner moves without scrolling
  and its button pauses it, a price board row (Premium Hand Wash) opens the request form with that
  service and $59.99 total (nothing was sent), and the gallery shows the owner's 18 photos. No
  errors or failed requests.

Rollback: Sites version 65 (commit `b5624ba`, the address change made in the Sites editor).

### Version 64 release

Published as Sites version 64 (commit `298ce7d`) on 2026-12-09 at about 3:35 PM Chicago time, with
the Sites helper from the owner's Mac (build and build check passed; 164 tests passed before
publishing). Request cleanup cutoff: 2026-12-09T21:28:00Z (3:28 PM Chicago).

Live checks after publishing (https://bubblelaneautospa.com):

- Every public page returns 200, the missing-page test 404, `/admin/` 401 without sign-in; the
  security policy header is unchanged.
- The first read saved the updated menu once: the pages carry settings revision 2 (menu version
  8) with tint $349 / $549; the tint page, its search description and the structured data agree
  (Window Tint minimum price 349, Ceramic Window Tint 549, headlights 49.99 / 59.99).
- "Hand-dried windows" on the home page, Express, Inside & Out and passes pages; no "towel"
  anywhere; every page loads `request-flow.js?v=2026-12-c`.
- One labelled test request was sent through the live form: `BL-C6F5A1D0810D` (Gold, SUV, $54.98,
  Saturday 12 December morning, source `website-check / test / release-64`). It is newer than the
  cutoff, so the cleanup keeps it. The cleanup itself runs on the owner's first dashboard load
  and could not be observed from here.

Version 65 was published the same evening from the owner's Mac. The checkout there was
unchanged at `298ce7d`, and the live site serves the same pages, files and settings as version 64
(settings revision 2, tint $349 / $549, the version 64 dashboard and request-form files).
Republishing does not affect the one-time request cleanup, which is keyed to its marker and cutoff.

Rollback: Sites version 63 (commit `076f384`). A rollback restores the old wording but not
deleted requests; tint stays $349 / $549 because it is now in the saved settings.

### Earlier releases

Published as Sites version 63 (commit `076f384`) on 2026-12-09 with the Sites helper from the
owner's Mac: tests, build and build check passed, deployment succeeded.

Live checks after publishing (https://bubblelaneautospa.com):

- Home page, all eight service pages and the privacy page return 200; the missing-page test returns 404.
- The security policy header is unchanged; the new journey script, stylesheet, engine and model
  are served from the site.
- Home page prices read $9.99 Express, $34.99 Inside & Out and $249.99 Full Detail; hours show
  Monday closed; no "Unavailable" text.
- In a browser at desktop and phone size the journey reached the live 3D state, pins showed,
  the gallery loaded the owner's photos, the open-now line was correct, and the Inside & Out
  request opened with Gold, SUV and $54.98 and reached the contact step. No request was sent.

Rollback: Sites version 62 (commit `45dc51e`).

### Earlier release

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
