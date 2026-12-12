import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { renderPublicCatalog } from '../server/public-catalog.ts';
import defaults from '../server/business-defaults.json' with { type: 'json' };

const root = fileURLToPath(new URL('../', import.meta.url));
const site = root + 'site/';
const home = (config = defaults) => renderPublicCatalog(readFileSync(site + 'index.html', 'utf8'), config, '/');
function helpers() {
  const mod = { exports: {} };
  vm.runInNewContext(readFileSync(site + 'assets/bl-journey.js', 'utf8'), { module: mod });
  return mod.exports;
}

test('scrolling maps to journey stops: each stop holds, then eases to the next', () => {
  const { positionFor, scrollFor } = helpers();
  const span = 5000, stops = 6;
  assert.equal(positionFor(-50, span, stops), 0);
  assert.equal(positionFor(0, span, stops), 0);
  assert.equal(positionFor(span, span, stops), 5);
  assert.equal(positionFor(span * 2, span, stops), 5);
  assert.equal(positionFor(100, 0, stops), 0, 'no scroll room means the first stop');
  let last = 0;
  for (let y = 0; y <= span; y += 25) {
    const p = positionFor(y, span, stops);
    assert.ok(p >= last - 1e-9 && p <= 5, 'position never runs backwards or past the last stop');
    last = p;
  }
  for (let i = 0; i < stops; i++) {
    const y = scrollFor(i, span, stops);
    assert.ok(Math.abs(positionFor(y, span, stops) - i) < 1e-9, 'stop ' + i + ' lands exactly');
    if (i < stops - 1) assert.equal(positionFor(y + span / (stops - 1) * 0.1, span, stops), i, 'stop ' + i + ' holds for a moment');
  }
});

test('pin labels keep their preferred side unless it would leave the stage', () => {
  const { pinDirection } = helpers();
  assert.equal(pinDirection(200, 1000, false), '');
  assert.equal(pinDirection(800, 1000, false), 'left');
  assert.equal(pinDirection(800, 1000, true), 'down-left');
  assert.equal(pinDirection(200, 1000, true), 'down');
  assert.equal(pinDirection(700, 1000, false, 'right'), '', 'a right-hand label stays right while it fits');
  assert.equal(pinDirection(900, 1000, false, 'right'), 'left');
  assert.equal(pinDirection(500, 1000, false, 'left'), 'left');
  assert.equal(pinDirection(100, 1000, false, 'left'), '', 'a left-hand label flips at the left edge');
});

test('the layout is chosen from the window shape, the same way before first paint and on resize', () => {
  const { layoutFor } = helpers();
  assert.deepEqual({ ...layoutFor(1440, 900) }, { mode: 'wide', live: true });
  assert.deepEqual({ ...layoutFor(390, 760) }, { mode: 'tall', live: true });
  assert.deepEqual({ ...layoutFor(1024, 1366) }, { mode: 'tall', live: true }, 'a portrait tablet puts the copy under the car');
  assert.deepEqual({ ...layoutFor(844, 390) }, { mode: 'tall', live: false }, 'a phone on its side gets the simple column');
  assert.deepEqual({ ...layoutFor(1280, 500) }, { mode: 'wide', live: false });
  assert.deepEqual({ ...layoutFor(375, 553) }, { mode: 'tall', live: true }, 'a small iPhone with its toolbar showing keeps the pinned stage');
  assert.deepEqual({ ...layoutFor(360, 520) }, { mode: 'tall', live: false }, 'too short to hold the car and the copy');
  // The head script makes the same choice before the page paints.
  const early = (w, h, reduce = false, svh = true) => {
    const attrs = {}, window = { innerWidth: w, innerHeight: h, IntersectionObserver() {}, requestAnimationFrame() {}, CSS: { supports: (prop, value) => svh || !/svh/.test(value) }, matchMedia: () => ({ matches: reduce }), location: { pathname: '/', hostname: 'bubblelaneautospa.com', href: 'https://bubblelaneautospa.com/' } };
    window.top = window.self = window;
    const document = { documentElement: { classList: { add() {} }, setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: k => { delete attrs[k]; } }, addEventListener() {} };
    vm.runInNewContext(readFileSync(site + 'assets/canonical-domain.js', 'utf8'), { window, document, URL });
    return attrs['data-stage'] || '';
  };
  for (const [w, h] of [[1440, 900], [1280, 720], [1024, 1366], [820, 1180], [390, 760], [375, 553], [360, 529], [360, 530], [320, 480], [844, 390], [1280, 500], [1536, 559], [1536, 560], [900, 857], [899, 600]]) {
    const { mode, live } = layoutFor(w, h);
    assert.equal(early(w, h), live ? mode : '', w + 'x' + h);
  }
  assert.equal(early(1440, 900, true), '', 'reduced motion keeps the simple column');
  assert.equal(early(1440, 900, false, false), '', 'a browser without svh units keeps the simple column');
});

test('the homepage journey has six stops, one headline and stills for every stop', () => {
  const html = home();
  const journey = html.match(/<section class="journey"[\s\S]*?<\/section>/)[0];
  const chapters = [...journey.matchAll(/<article class="chapter[^"]*" id="stop-(\d)" data-chapter="(\d)"/g)];
  assert.deepEqual(chapters.map(c => c[2]), ['0', '1', '2', '3', '4', '5']);
  chapters.forEach(c => assert.equal(c[1], c[2]));
  assert.equal(journey.match(/<h1\b/g).length, 1, 'the headline sits in the first stop');
  assert.equal(journey.match(/class="journey-nav"[\s\S]*?<\/nav>/)[0].match(/<a /g).length, 6);
  for (const kind of ['wide', 'tall', 'still']) for (let i = 0; i < 6; i++) {
    assert.ok(existsSync(site + 'assets/wash/' + kind + '-' + i + '.webp'), kind + '-' + i + '.webp');
  }
  assert.match(journey, /data-stills="\/assets\/wash"/);
  assert.match(journey, /<canvas class="journey-canvas" aria-hidden="true">/);
  assert.match(journey, /<div class="journey-pins" aria-hidden="true">/, 'pins repeat prices that are also in the text');
  assert.match(journey, /data-motion-toggle hidden aria-pressed="false"/);
});

test('pins name a feature on a part the 3D engine knows; prices stay in the list beside the car', () => {
  const engine = readFileSync(root + 'src3d/engine.js', 'utf8');
  const parts = new Set([...engine.matchAll(/\bhot\.([a-z]+) = /g)].map(m => m[1]));
  const html = home();
  const pins = [...html.matchAll(/<div class="pin" data-pin="([a-z]+)" data-chapter="(\d)"[^>]*><i><\/i><span>(.*?)<\/span><\/div>/g)];
  assert.ok(pins.length >= 6 && pins.length <= 10);
  for (const [, part, chapter, label] of pins) {
    assert.ok(parts.has(part), part + ' is a known hotspot');
    assert.ok(Number(chapter) >= 1 && Number(chapter) <= 4);
    assert.doesNotMatch(label, /\$\d/, 'a pin does not repeat a price');
  }
  assert.match(html, /data-pin="wheels"[^>]*><i><\/i><span><small>Ultimate adds<\/small>Wheels \+ underbody<\/span>/);
});

test('each stop shows current prices and one primary action for its kind of customer', () => {
  const journey = html => html.match(/<section class="journey"[\s\S]*?<\/section>/)[0];
  const stop = (html, n) => journey(html).match(new RegExp('<article class="chapter[^"]*" id="stop-' + n + '"[\\s\\S]*?<\\/article>'))[0];
  const html = home();
  // Tunnel: directions. Inside & Out: compare. Detailing: request a time. Specialty: view services. Passes: compare passes.
  assert.match(stop(html, 1), /<a class="btn" href="https:\/\/www\.google\.com\/maps\/dir\/[^"]*"[^>]*>Get directions<\/a>/);
  assert.match(stop(html, 2), /<a class="btn" href="#inside">Compare packages<\/a>/);
  assert.doesNotMatch(stop(html, 2), /data-request=/, 'the home page stop does not pick a package for the customer');
  assert.match(stop(html, 3), /<a class="btn" href="\/\?service=Full%20Detail#request" data-request="Full Detail">Request a time<\/a>/);
  assert.match(stop(html, 4), /<a class="btn" href="#specialty">View services<\/a>/);
  assert.match(stop(html, 5), /<a class="btn" href="\/memberships\/">Compare passes<\/a>/);
  for (let n = 1; n <= 5; n++) assert.equal(stop(html, n).match(/class="btn"/g).length, 1, 'stop ' + n + ' has one primary button');
  assert.match(stop(html, 1), /<p class="price-tag"><small>from<\/small>\$9\.99<\/p>/);
  // What each express wash includes, in the owner's words (2026-12-11).
  assert.match(stop(html, 1), /Basic Express<small>Presoak, soft-cloth wash, power air dry, hand-dried windows<\/small><\/span><b>\$9\.99<\/b>/);
  assert.match(stop(html, 1), /Ultimate Express<small>Adds tire pre-scrub, underbody, triple foam, wheels, full towel dry, tire shine<\/small><\/span><b>\$19\.99<\/b>/);
  // Each pass price sits with its own benefit.
  assert.match(stop(html, 5), /Exterior passes<small>Unlimited tunnel washes, up to one a day<\/small><\/span><b><small>from<\/small> \$19\.99<\/b>/);
  assert.match(stop(html, 5), /Inside &amp; Out passes<small>Four visits a month, no rollover<\/small><\/span><b><small>from<\/small> \$89\.99<\/b>/);
  const changed = structuredClone(defaults);
  changed.services['Basic Express'].price = 1299; changed.services['Silver Monthly'].price = 9499;
  assert.match(stop(home(changed), 1), /<p class="price-tag"><small>from<\/small>\$12\.99<\/p>/);
  assert.match(stop(home(changed), 5), /<b><small>from<\/small> \$94\.99<\/b>/);
  // With the cheapest pass of a group switched off, the stop shows the next one, never "Unavailable".
  const noBasic = structuredClone(defaults); noBasic.services['Basic Monthly'].enabled = false; noBasic.services['Silver Monthly'].enabled = false;
  assert.match(stop(home(noBasic), 5), /Exterior passes<small>[^<]*<\/small><\/span><b><small>from<\/small> \$34\.99<\/b>/);
  assert.match(stop(home(noBasic), 5), /Inside &amp; Out passes<small>[^<]*<\/small><\/span><b><small>from<\/small> \$129\.99<\/b>/);
  assert.doesNotMatch(journey(home(noBasic)), /Unavailable/);
});

test('switching services off never leaves "Unavailable" text, an empty stop or a dead link on the home page', () => {
  const off = (...names) => { const c = structuredClone(defaults); for (const n of names) (c.services[n] || c.offers[n]).enabled = false; return home(c); };
  const visible = html => html.replace(/<(\w+)\b[^>]*\shidden(?=[\s>])[^>]*>[\s\S]*?<\/\1>/g, '');
  const cases = { 'Basic Monthly': ['Basic Monthly'], 'Ultimate Monthly': ['Ultimate Monthly'], 'Silver Monthly': ['Silver Monthly'], 'Mini Headlight Polish': ['Mini Headlight Polish'], 'Regular Headlight Restoration': ['Regular Headlight Restoration'], 'Hand Wash': ['Hand Wash'], 'both hand washes': ['Hand Wash', 'Premium Hand Wash'], 'Full Detail': ['Full Detail'], 'Gold': ['Gold'], 'BUBBLE10': ['BUBBLE10'] };
  for (const [label, names] of Object.entries(cases)) {
    const html = off(...names);
    const journey = visible(visible(html.match(/<section class="journey"[\s\S]*?<\/section>/)[0]));
    assert.doesNotMatch(journey, /Unavailable/, label + ': journey');
    const board = visible(visible(html.slice(html.indexOf('id="prices"'), html.indexOf('id="work"'))));
    assert.doesNotMatch(board, />[^<]*Unavailable/, label + ': price board, passes and specialty');
  }
  // Detailing stop: gone with all three services, and its links follow what is left.
  const none = off('Full Detail', 'Hand Wash', 'Premium Hand Wash');
  assert.match(none, /id="stop-3" data-chapter="3"[^>]* hidden>/);
  assert.match(none, /<a href="#stop-3" hidden>/);
  assert.match(off('Hand Wash', 'Premium Hand Wash'), /<a class="link-arrow" href="\/auto-detailing\/#hand-wash" hidden>Hand wash options<\/a>/);
  // With Full Detail off, the stop keeps a way to ask for a time and lists what is left.
  const handOnly = off('Full Detail', 'Hand Wash');
  const stop3 = handOnly.match(/<article class="chapter[^"]*" id="stop-3"[\s\S]*?<\/article>/)[0];
  assert.doesNotMatch(stop3, /service=Full%20Detail/);
  assert.match(stop3, /<a class="btn btn-fallback" href="\/\?service=Not%20sure%20yet#request" data-request="Not sure yet">Request a time<\/a>/);
  assert.match(stop3, /<li class="row-alt"><span>Premium Hand Wash<small>[^<]*<\/small><\/span><b>\$\d+\.\d\d<\/b><\/li>/);
  // Express and Inside & Out stops, their navigation links and the opening line follow the menu too.
  const noTunnel = off('Basic Express', 'Ultimate Express');
  assert.match(noTunnel, /id="stop-1" data-chapter="1"[^>]* hidden>/);
  assert.match(noTunnel, /<a href="#stop-1" hidden>/);
  assert.doesNotMatch(visible(visible(noTunnel.match(/<section class="journey"[\s\S]*?<\/section>/)[0])), /Unavailable|Drive-through washes/);
  assert.doesNotMatch(noTunnel.match(/<meta name="description" content="[^"]*">/)[0], /Unavailable/, 'search description');
  assert.match(noTunnel, /<meta name="description" content="Car wash and auto detailing at 731 S Addison Rd, Addison, IL\. See current services and prices, and request a time\.">/);
  const noInside = off('Silver', 'Gold', 'Diamond');
  assert.match(noInside, /id="stop-2" data-chapter="2"[^>]* hidden>/);
  assert.match(noInside, /<a href="#stop-2" hidden>/);
  assert.doesNotMatch(noInside.match(/<meta name="description" content="[^"]*">/)[0], /Unavailable/);
  assert.match(home(), /<meta name="description" content="Car wash and auto detailing at 731 S Addison Rd, Addison, IL\. Express tunnel from \$9\.99, Inside &amp; Out from \$\d+\.\d\d, hand wash and Full Detail\. Request a time\.">/);
  assert.match(off('BUBBLE10'), /<li class="fact-offer" hidden>/);
  assert.match(off('BUBBLE10'), /<p class="menu-offer" hidden><span class="code">BUBBLE10<\/span>/);
  assert.doesNotMatch(home(), /<li class="fact-offer" hidden>/);
  assert.match(off('One-Step Paint Correction', 'Two-Step Paint Correction', 'Ceramic Coatings'), /<li hidden><span>Paint correction &amp; ceramic/);
  assert.match(off('Full Detail'), /<details hidden><summary>What’s the difference between Inside &amp; Out and a Full Detail\?/);
});

test('real photos are labelled with the service they show', () => {
  const html = home();
  assert.match(html, /mercedes-amg-gt-interior-900\.webp"[^>]*alt="[^"]*after a Diamond clean[^"]*"[^>]*><figcaption>Customer car · after a Diamond clean<\/figcaption>/);
  const detail = html.slice(html.indexOf('id="detail"'), html.indexOf('</section>', html.indexOf('id="detail"')));
  assert.doesNotMatch(detail, /<img /, 'no photo stands in for a Full Detail result until the owner supplies one');
});

test('the package selector marks an add-on that the chosen package already includes', () => {
  const html = home();
  assert.match(html, /<li data-included-with="Gold Diamond"><span>Rubber-mat wash <small>· included with Gold and Diamond<\/small><\/span><span data-addon-price>\$4\.99<\/span><\/li>/);
  for (const tier of ['Silver', 'Gold', 'Diamond']) {
    assert.match(html, new RegExp('<button type="button" class="slab" data-tier="' + tier + '" aria-pressed="false"><span>' + tier + ' <b data-size-price="' + tier + '">'));
    assert.match(html, new RegExp('href="/\\?service=' + tier + '#request" data-request="' + tier + '" data-size-aware>Request ' + tier + '</a>'));
  }
  const script = readFileSync(site + 'assets/bl.js', 'utf8');
  assert.match(script, /'Included with ' \+ tier/);
});

test('a stop that is switched off is served hidden, with its navigation link', () => {
  const off = structuredClone(defaults);
  for (const name of Object.keys(off.services)) if (/Monthly$/.test(name)) off.services[name].enabled = false;
  const html = home(off);
  assert.match(html, /id="stop-5" data-chapter="5"[^>]* hidden>/);
  assert.match(html, /<a href="#stop-5" hidden>/);
  assert.doesNotMatch(home(), /id="stop-5"[^>]* hidden>/);
  const script = readFileSync(site + 'assets/bl-journey.js', 'utf8');
  assert.match(script, /querySelectorAll\('\.chapter'\)\)\.filter\(shown\)/, 'hidden stops are left out of the scroll journey');
  // The pinned copy layer clips without becoming something a link or find-in-page can scroll.
  const css = readFileSync(site + 'assets/bl.css', 'utf8');
  assert.match(css, /\.journey-chapters \{[^}]*overflow: hidden; overflow: clip; \}/);
  assert.match(script, /copyLayer\.addEventListener\('scroll'/);
  assert.match(script, /webglcontextlost', function \(\) \{ lost = true; show\(\); \}/);
});

test('the 3D bundle and model are self-hosted, small and safe for the site security policy', () => {
  const html = home();
  assert.match(html, /http-equiv="Content-Security-Policy" content="script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'"/);
  const enginePath = html.match(/data-engine="(\/assets\/[^"?]+)/)[1], modelPath = html.match(/data-model="(\/assets\/[^"?]+)/)[1];
  const bundle = readFileSync(site + enginePath.slice(1), 'utf8');
  assert.doesNotMatch(bundle, /\beval\(|new Function\(/, 'no runtime code generation');
  assert.doesNotMatch(bundle, /new Worker\(|importScripts\(/, 'no workers');
  assert.doesNotMatch(bundle, /https?:\/\/(?!www\.w3\.org|threejs\.org|github\.com|jcgt\.org|en\.wikipedia\.org|[a-z.]*khronos\.org)[a-z0-9.-]+\.[a-z]{2,}\/[^\s"'`]*\.(?:js|wasm|glb|gltf|hdr|png|jpg)/i, 'no remote scripts, models or textures');
  assert.ok(statSync(site + enginePath.slice(1)).size < 800_000, 'engine bundle stays under 800 KB before compression');
  const model = readFileSync(site + modelPath.slice(1));
  assert.equal(model.subarray(0, 4).toString('latin1'), 'glTF');
  assert.ok(model.length < 2_000_000, 'model stays under 2 MB');
  assert.doesNotMatch(model.toString('latin1'), /Khronos|3D ?Commerce/i, 'third-party logos were removed from the model');
});

test('the 3D model is credited under its licence and described as an illustration', () => {
  const privacy = renderPublicCatalog(readFileSync(site + 'privacy.html', 'utf8'), defaults, '/privacy');
  assert.match(privacy, /<h2 id="credits">Credits<\/h2>/);
  assert.match(privacy, /Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH/);
  assert.match(privacy, /href="https:\/\/creativecommons\.org\/licenses\/by\/4\.0\/"/);
  assert.match(privacy, /logos were removed, the model was simplified and recolored/);
  assert.match(home(), /href="\/privacy#credits">Credits<\/a>/);
  assert.match(home(), /The 3D car is an illustration, not a customer vehicle/);
  assert.ok(existsSync(site + 'assets/models/LICENSE.txt'));
});

test('default opening hours close on Monday', () => {
  assert.equal(defaults.hours[1], null);
  assert.deepEqual(defaults.hours[2], { open: '09:30', close: '17:30' });
  assert.match(home(), /Mon Closed/);
});

test('the moving banner runs on its own, can be paused by anyone, and stays still for reduced motion', () => {
  const html = home();
  const banner = html.match(/<div class="marquee" data-marquee>[\s\S]*?<\/button><\/div>/)[0];
  assert.match(banner, /<div class="marquee-track" aria-hidden="true">/, 'the words are decoration for screen readers');
  assert.match(banner, /<button type="button" class="marquee-toggle" data-marquee-toggle aria-pressed="false" aria-label="Pause the moving banner">/);
  assert.equal((banner.match(/<span>/g) || []).length, (banner.match(/<span class="repeat">/g) || []).length, 'two identical halves for a seamless loop');
  const css = readFileSync(site + 'assets/bl.css', 'utf8');
  assert.match(css, /\.marquee-track \{[^}]*animation: marquee \d+s linear infinite;/);
  assert.match(css, /\.marquee\.is-paused \.marquee-track, \.motion-paused \.marquee-track \{ animation-play-state: paused; \}/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{ \.marquee-track \{ animation: none;[^}]*\} \.marquee-track \.repeat, \.marquee-toggle, \.marquee::after \{ display: none; \} \}/);
  const script = readFileSync(site + 'assets/bl.js', 'utf8');
  assert.doesNotMatch(script, /scrollY \* 0\.35/, 'no longer tied to scrolling');
  assert.match(script, /\[data-marquee-toggle\]/);
  assert.match(readFileSync(site + 'assets/bl-journey.js', 'utf8'), /classList\.toggle\('motion-paused', paused\)/);
});

test('a first-time visitor sees the Express price, how to come in, the offer and one clear price board', () => {
  const html = home();
  const hero = html.match(/<article class="chapter chapter-hero"[\s\S]*?<\/article>/)[0];
  assert.match(hero, /<p class="price-tag"><small>Express from<\/small>\$9\.99<\/p><p class="hero-note">No appointment\.<br>Just drive in\.<\/p>/);
  assert.match(hero, /<a class="fact-link" href="https:\/\/www\.google\.com\/maps\/dir\/[^"]*"[^>]*>[\s\S]*?Get directions<\/a>/);
  assert.match(hero, /<li class="fact-offer"><a href="#offer"><span class="code">BUBBLE10<\/span>10% off your first visit<\/a><\/li>/);
  // The menu leads with Express; the phone bar offers call, directions and a request.
  assert.match(html, /<nav class="main-nav" id="main-nav" aria-label="Main navigation">\s*<a href="\/express-wash\/">Express<\/a>/);
  assert.match(html, /<nav class="action-bar"[^>]*><a class="btn btn-ghost action-call" href="tel:\+12243236938" aria-label="Call \(224\) 323-6938">[\s\S]*?Directions<\/a><a class="btn"[^>]*>Request a time<\/a><\/nav>/);
  // Page order below the journey: banner, find us, reviews, price board, our work, questions. Each service is listed once.
  const order = ['class="marquee"', 'id="visit"', 'id="reviews"', 'id="prices"', 'id="work"', 'id="faq-heading"'].map(marker => html.indexOf(marker));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), 'sections in order: ' + order.join(', '));
  assert.equal((html.match(/id="visit"/g) || []).length, 1);
  assert.doesNotMatch(html, /section-blue|id="specialty-heading"|class="board-card" id="express"/, 'no repeated passes band, specialty section or Express card');
  // Requestable rows open the form with that service chosen; the first-visit saving is concrete.
  assert.match(html, /<a class="menu-link" href="\/\?service=Premium%20Hand%20Wash#request" data-request="Premium Hand Wash">/);
  assert.match(html, /<p class="menu-offer"><span class="code">BUBBLE10<\/span><span><strong>10% off your first visit\.<\/strong><span> Gold for a sedan: <strong id="offer-price">\$44\.99<\/strong> instead of \$49\.99\.<\/span>/);
  assert.match(html, /<details open><summary>Do I need an appointment\?<\/summary>/);
});

