import assert from 'node:assert/strict';
import { readFileSync, globSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import vm from 'node:vm';
import { renderPublicCatalog } from '../server/public-catalog.ts';
import defaults from '../server/business-defaults.json' with { type: 'json' };

const site = fileURLToPath(new URL('../site/', import.meta.url));
const pages = globSync('**/*.html', { cwd: site }).filter(f => !f.startsWith('admin/') && !/^(paint-protection-film|remote-starters)\//.test(f));
const render = (file, config = defaults) => renderPublicCatalog(readFileSync(site + file, 'utf8'), config, '/' + file.replace(/index\.html$/, ''));
function loadHelpers() {
  const mod = { exports: {} };
  vm.runInNewContext(readFileSync(site + 'assets/bl.js', 'utf8'), { module: mod });
  return mod.exports;
}

test('every public page renders the shared shell, one request dialog and no leftover template markers', () => {
  assert.ok(pages.length >= 11);
  for (const file of pages) {
    const html = render(file);
    assert.doesNotMatch(html, /<!--(site-header|site-footer|visit|action-bar|request-dialog)-->/, file);
    assert.doesNotMatch(html, /\[\[[a-z]+(?::|\]\])/i, file);
    assert.equal(html.match(/id="request-dialog"/g)?.length, 1, file + ' has exactly one request dialog');
    assert.equal(html.match(/<h1\b/g)?.length, 1, file + ' has one h1');
    assert.match(html, /<title>[^<]{20,70}<\/title>/, file + ' title length');
    const description = html.match(/<meta name="description" content="([^"]+)"/)?.[1] || '';
    assert.ok(description.length >= 70 && description.length <= 175, file + ' description length ' + description.length);
    assert.match(html, /href="\/privacy#privacy"/, file + ' footer privacy link');
    assert.match(html, /\/assets\/visit-source\.js[\s\S]*\/assets\/request-flow\.js/, file + ' source tracking loads before the request form');
    assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>/, file + ' has no inline executable script');
  }
});

test('hours in the hero, visit block and form follow the saved settings, including the Monday closure', () => {
  const config = structuredClone(defaults);
  config.hours[1] = null; config.hours[2] = { open: '09:30', close: '17:30' };
  const home = render('index.html', config);
  assert.match(home, /Mon Closed/);
  assert.doesNotMatch(home, /Closed Tuesdays?|Tue Closed/);
  const ld = JSON.parse(home.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.deepEqual(ld.openingHoursSpecification.map(o => o.dayOfWeek), ['Sunday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']);
});

test('the open-now line uses Chicago time, the saved hours and holiday closures', () => {
  const { openStatusAt } = loadHelpers();
  const c = structuredClone(defaults);
  c.hours[1] = { open: '09:30', close: '17:30' }; c.hours[2] = null; // this case: open Monday, closed Tuesday
  assert.deepEqual({ ...openStatusAt(c, { day: 1, date: '2026-12-07', time: '10:15' }) }, { open: true, text: 'Open now · until 5:30pm' });
  assert.equal(openStatusAt(c, { day: 1, date: '2026-12-07', time: '08:00' }).text, 'Closed now · opens today 9:30am');
  assert.equal(openStatusAt(c, { day: 1, date: '2026-12-07', time: '17:30' }).text, 'Closed now · opens Wednesday 9:30am');
  assert.equal(openStatusAt(c, { day: 2, date: '2026-12-08', time: '11:00' }).text, 'Closed now · opens tomorrow 9:30am');
  c.holidays = ['2026-12-09'];
  assert.equal(openStatusAt(c, { day: 2, date: '2026-12-08', time: '11:00' }).text, 'Closed now · opens Thursday 9:30am');
  assert.equal(openStatusAt({ hours: [null, null, null, null, null, null, null], holidays: [] }, { day: 1, date: '2026-12-07', time: '10:00' }).text, 'Call for hours');
  assert.equal(openStatusAt(null, { day: 1, date: '2026-12-07', time: '10:00' }), null);
});

test('gallery captions split vehicle and service without rewriting owner text', () => {
  const { splitCaption } = loadHelpers();
  assert.deepEqual({ ...splitCaption('Porsche front · Diamond deep clean') }, { subject: 'Porsche front', service: 'Diamond deep clean' });
  assert.deepEqual({ ...splitCaption('Mercedes second row · Full Detail') }, { subject: 'Mercedes second row', service: 'Full Detail' });
  assert.deepEqual({ ...splitCaption('<img src=x onerror=alert(1)>') }, { subject: '<img src=x onerror=alert(1)>', service: '' });
  assert.deepEqual({ ...splitCaption(null) }, { subject: '', service: '' });
  const source = readFileSync(site + 'assets/bl.js', 'utf8');
  assert.doesNotMatch(source, /innerHTML|insertAdjacentHTML|outerHTML/, 'Owner captions are written as text only');
});

test('service request links open the form in place and keep a working no-script deep link', () => {
  for (const [file, service] of [['inside-out-car-wash/index.html', 'Gold'], ['auto-detailing/index.html', 'Full Detail'], ['headlight-restoration/index.html', 'Mini Headlight Polish'], ['dealers/index.html', 'Dealer / fleet care']]) {
    const html = render(file);
    const href = '/?service=' + encodeURIComponent(service) + '#request';
    assert.ok(html.includes('href="' + href + '" data-request="' + service + '"'), file + ' ' + service);
  }
  const memberships = render('memberships/index.html');
  assert.match(memberships, /href="\/\?service=Gold%20Monthly&amp;coupon=BUBBLE20#request" data-request="Gold Monthly" data-coupon="BUBBLE20"/);
});

test('one public name per service across pages and the request form', () => {
  const all = pages.map(f => render(f)).join('\n');
  assert.doesNotMatch(all, /Regular exterior hand wash|Basic Exterior|Ultimate Exterior|Silver Inside &amp; Out pass/);
  assert.match(all, /<option value="Hand Wash">Hand Wash · from \$39\.99<\/option>/);
});

test('social previews, canonical links and structured data are present on public pages', () => {
  for (const file of pages.filter(f => f !== '404.html')) {
    const html = render(file);
    assert.match(html, /<link rel="canonical" href="https:\/\/bubblelaneautospa\.com\//, file);
    assert.match(html, /<meta property="og:image" content="https:\/\/bubblelaneautospa\.com\/assets\/bubble-lane-social-2026\.jpg">/, file);
  }
  const home = JSON.parse(render('index.html').match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  assert.equal(home['@type'], 'AutoWash');
  assert.ok(home.sameAs.includes('https://www.instagram.com/bubblelaneautospa/'));
  assert.ok(home.sameAs.includes('https://www.tiktok.com/@bubble.lane.autospa'));
  const notFound = render('404.html');
  assert.match(notFound, /<meta name="robots" content="noindex, follow">/);
  assert.doesNotMatch(notFound, /rel="canonical"/);
});
