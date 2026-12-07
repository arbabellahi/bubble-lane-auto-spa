import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

// Browser-side half of "where did this request come from". These tests need no
// database, so they also run on older Node versions. The server half is tested in
// owner-booking.test.mjs.
const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const visitSource = read('site/assets/visit-source.js');
// Objects built inside a vm context have another Object prototype, which
// deepStrictEqual rejects; compare plain copies instead.
const plain = value => value === undefined ? value : JSON.parse(JSON.stringify(value));
const { tag, host, parse, choose, clean } = (() => {
  const box = { exports: {} };
  runInNewContext(visitSource, { module: box, URLSearchParams, URL });
  const { parse, choose, clean } = box.exports;
  return { tag: box.exports.tag, host: box.exports.host,
    parse: (...args) => plain(parse(...args)), choose: (...args) => plain(choose(...args)), clean: (...args) => plain(clean(...args)) };
})();

test('only campaign labels and the referrer host are read, lowercased', () => {
  const found = parse('?utm_source=Instagram&utm_medium=Social&utm_campaign=Bubble-Launch&utm_content=IG_bio&service=Gold&name=Sam',
    'https://l.instagram.com/?u=https%3A%2F%2Fexample.com%2Fprivate%3Fid%3D7&e=abc', 'bubblelaneautospa.com');
  assert.deepEqual(found, {
    utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'bubble-launch', utm_content: 'ig_bio',
    referrer_host: 'l.instagram.com',
  });
  // Nothing from the rest of the address or other parameters is ever kept.
  assert.doesNotMatch(JSON.stringify(found), /private|example\.com|Sam|Gold|abc/);
});

test('values that are not short labels are dropped, never trimmed or kept', () => {
  assert.equal(tag('person@example.com'), '');
  assert.equal(tag('call 312 555 0199'), '');
  assert.equal(tag('a/b'), '');
  assert.equal(tag('x'.repeat(65)), '');
  assert.equal(tag('x'.repeat(64)), 'x'.repeat(64));
  assert.equal(tag('-leading-dash'), '');
  assert.equal(tag(null), '');
  assert.equal(tag(['ig']), 'ig');
  assert.deepEqual(parse('?utm_source=ig&utm_content=sam%40example.com&utm_medium=%3Cscript%3E', '', 'bubblelaneautospa.com'), { utm_source: 'ig' });
  assert.equal(host('user:pw@evil.example'), '');
  assert.equal(host('www.TikTok.com'), 'tiktok.com');
});

test('a visit from our own pages or with no referrer has no referrer host', () => {
  for (const referrer of ['', 'not a url', 'https://bubblelaneautospa.com/express-wash/', 'https://www.bubblelaneautospa.com/', 'https://staging.bubblelaneautospa.com/', 'https://preview.example.test/page']) {
    const own = referrer.includes('preview.example.test') ? 'preview.example.test' : 'bubblelaneautospa.com';
    assert.deepEqual(parse('', referrer, own), {}, referrer);
  }
  assert.deepEqual(parse('', 'https://www.google.com/search?q=car+wash', 'bubblelaneautospa.com'), { referrer_host: 'google.com' });
});

test('a tagged link replaces an earlier source; otherwise the first source of the visit stays', () => {
  const tagged = { utm_source: 'instagram', utm_content: 'ig-bio' };
  const referrerOnly = { referrer_host: 'google.com' };
  assert.deepEqual(choose({}, tagged), tagged);
  assert.deepEqual(choose(referrerOnly, tagged), tagged);
  assert.deepEqual(choose(tagged, {}), tagged);
  assert.deepEqual(choose(tagged, referrerOnly), tagged);
  assert.deepEqual(choose(referrerOnly, { referrer_host: 'bing.com' }), referrerOnly);
  assert.deepEqual(choose({}, {}), {});
  assert.deepEqual(choose(undefined, undefined), {});
  assert.deepEqual(clean({ utm_source: 'ig', utm_medium: 'a b', referrer_host: 'bubblelaneautospa.com', extra: 'x' }), { utm_source: 'ig' });
});

function browser({ url, referrer = '', storage }) {
  const parts = new URL(url);
  const cookieWrites = [];
  const document = { referrer, set cookie(value) { cookieWrites.push(value); }, get cookie() { return ''; } };
  const window = { location: { search: parts.search, hostname: parts.hostname }, sessionStorage: storage };
  runInNewContext(visitSource, { window, document, URLSearchParams, URL, JSON });
  return { window, cookieWrites };
}
function memoryStorage() {
  const items = new Map();
  return { getItem: key => items.has(key) ? items.get(key) : null, setItem: (key, value) => items.set(key, String(value)), items };
}

test('the visit keeps its source in sessionStorage across pages, with no cookies', () => {
  const storage = memoryStorage();
  const landing = browser({ url: 'https://bubblelaneautospa.com/?utm_source=instagram&utm_medium=social&utm_campaign=launch&utm_content=ig-bio',
    referrer: 'https://l.instagram.com/?u=x', storage });
  assert.deepEqual(plain(landing.window.BubbleLaneSource.get()), {
    utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'launch', utm_content: 'ig-bio', referrer_host: 'l.instagram.com',
  });
  assert.equal(storage.items.size, 1);
  // The next page of the same visit has no tags and an internal referrer.
  const next = browser({ url: 'https://bubblelaneautospa.com/express-wash/', referrer: 'https://bubblelaneautospa.com/', storage });
  assert.equal(plain(next.window.BubbleLaneSource.get()).utm_content, 'ig-bio');
  assert.equal(next.cookieWrites.length + landing.cookieWrites.length, 0);
  // Tampered storage cannot smuggle in anything that is not a short label.
  storage.setItem('bl_visit_source', JSON.stringify({ utm_source: 'ig', utm_content: 'me@example.com', name: 'Sam' }));
  assert.deepEqual(plain(browser({ url: 'https://bubblelaneautospa.com/', storage }).window.BubbleLaneSource.get()), { utm_source: 'ig' });
});

test('a direct visit, blocked storage, or broken storage never breaks the page', () => {
  assert.deepEqual(plain(browser({ url: 'https://bubblelaneautospa.com/', storage: memoryStorage() }).window.BubbleLaneSource.get()), {});
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  const tagged = browser({ url: 'https://bubblelaneautospa.com/?utm_source=tiktok&utm_content=tt-bio', storage: blocked });
  assert.deepEqual(plain(tagged.window.BubbleLaneSource.get()), { utm_source: 'tiktok', utm_content: 'tt-bio' });
  const corrupt = memoryStorage(); corrupt.setItem('bl_visit_source', '{not json');
  assert.deepEqual(plain(browser({ url: 'https://bubblelaneautospa.com/', storage: corrupt }).window.BubbleLaneSource.get()), {});
});

test('the request payload carries the source labels only, and nothing for a direct visit', () => {
  const bookingClient = { exports: {} };
  runInNewContext(read('site/assets/request-flow.js'), {
    module: bookingClient, BUSINESS_CONFIG: JSON.parse(read('server/business-defaults.json')),
    AbortController, setTimeout, clearTimeout,
  });
  const { buildSubmission } = bookingClient.exports;
  const form = { service: 'Gold', size: '0', name: 'Test', phone: '3125550199', email: '', vehicle: 'Car', date: '', window: 'flexible', notes: '', honey: '' };
  const direct = buildSubmission(form, 'BL-TEST-DIRECT001');
  for (const field of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer_host']) assert.equal(Object.hasOwn(direct, field), false);
  assert.deepEqual(plain(buildSubmission(form, 'BL-TEST-DIRECT001', {})), plain(direct));
  const tagged = buildSubmission(form, 'BL-TEST-TAGGED001', {
    utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'launch', utm_content: 'ig-bio', referrer_host: 'l.instagram.com',
    request_reference: 'BL-OVERRIDE-ATTEMPT', service: 'Diamond', phone: '0', extra: 'x', utm_term: 'nope',
  });
  assert.equal(tagged.utm_content, 'ig-bio');
  assert.equal(tagged.referrer_host, 'l.instagram.com');
  assert.equal(tagged.request_reference, 'BL-TEST-TAGGED001');
  assert.equal(tagged.service, 'Gold');
  assert.equal(tagged.phone, '3125550199');
  assert.equal(Object.hasOwn(tagged, 'extra'), false);
  assert.equal(Object.hasOwn(tagged, 'utm_term'), false);
});

test('the admin list shows the source, and requests saved before source tracking still display', () => {
  const dashboard = read('site/assets/owner-dashboard.js');
  const start = dashboard.indexOf('function sourceFact('), end = dashboard.indexOf('function contact(');
  assert.ok(start > 0 && end > start, 'sourceFact must exist in the dashboard');
  const context = { fact: (title, value, note) => ({ title, value, note }), result: null };
  runInNewContext(dashboard.slice(start, end) + '\nresult = sourceFact;', context);
  const show = (...args) => plain(context.result(...args));
  // A request saved before this change has none of the fields (undefined) or nulls.
  assert.deepEqual(show({ name: 'Old request' }), { title: 'Source', value: 'Not recorded', note: '' });
  assert.deepEqual(show({ utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null, referrerHost: null }), { title: 'Source', value: 'Not recorded', note: '' });
  assert.deepEqual(show({ utmSource: 'instagram', utmMedium: 'social', utmCampaign: 'launch', utmContent: 'ig-bio', referrerHost: 'l.instagram.com' }),
    { title: 'Source', value: 'instagram / social / launch / ig-bio', note: 'Sent by l.instagram.com' });
  assert.deepEqual(show({ referrerHost: 'google.com' }), { title: 'Source', value: 'Link from google.com', note: '' });
  assert.deepEqual(show({ utmSource: 'tiktok', utmContent: 'tt-bio' }), { title: 'Source', value: 'tiktok / tt-bio', note: '' });
  // The dashboard places it in the booking card and bumps its cache version.
  assert.match(dashboard, /fact\('Vehicle', booking\.vehicle, booking\.vehicleSize\), sourceFact\(booking\)/);
  assert.match(read('site/admin/owner.html'), /owner-dashboard\.js\?v=booking-source-1/);
});

test('every customer page loads the capture script before the request form and measurement scripts', () => {
  const pages = ['index.html', 'privacy.html', 'express-wash/index.html', 'inside-out-car-wash/index.html', 'auto-detailing/index.html',
    'window-tint/index.html', 'engine-wash/index.html', 'memberships/index.html', 'dealers/index.html', 'headlight-restoration/index.html'];
  for (const page of pages) {
    const html = read('site/' + page);
    const capture = html.indexOf('/assets/visit-source.js');
    assert.ok(capture > 0, page + ' must load visit-source.js');
    assert.equal(html.split('/assets/visit-source.js').length, 2, page + ' loads it once');
    assert.ok(capture < html.indexOf('/assets/site-events.js'), page + ' loads it before site-events.js');
  }
  const home = read('site/index.html');
  assert.ok(home.indexOf('/assets/visit-source.js') < home.indexOf('/assets/request-flow.js'));
});
