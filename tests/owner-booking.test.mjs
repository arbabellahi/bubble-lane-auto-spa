import { requestDialog } from '../server/partials.ts';
import assert from 'node:assert/strict';
import {createECDH, randomBytes} from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { checkCSRF, csrfToken, requireOwner, sameOrigin } from '../server/security.ts';
import {engineNotice} from '../server/engine-notice.ts';
import { validateBooking, validateSource, sendPushToOwner, OLD_REQUESTS_CUTOFF, OLD_REQUESTS_MARKER } from '../server/bookings.ts';
import { imageInfo } from '../server/photos.ts';
import { MENU_UPDATE_NOTE } from '../server/business.ts';

// Vite's ?raw HTML import is the only browser build convention needed by app.ts.
const rawHook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('?raw')) return { url: new URL(specifier, context.parentURL).href, shortCircuit: true };
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?raw')) {
      const file = new URL(url); file.search = '';
      return { format: 'module', source: `export default ${JSON.stringify(readFileSync(file, 'utf8'))}`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});
const { handleRequest } = await import('../server/app.ts');
rawHook.deregister();

// Exercise the production browser calculator alongside server validation without a DOM or network.
const bookingClient = { exports: {} };
runInNewContext(readFileSync(new URL('../site/assets/request-flow.js', import.meta.url), 'utf8'), {
  module:bookingClient, BUSINESS_CONFIG:JSON.parse(readFileSync(new URL('../server/business-defaults.json',import.meta.url),'utf8')),
  AbortController,setTimeout,clearTimeout
});
const { getQuote } = bookingClient.exports;

test('generic requests start with help, while explicit selections and service-specific links remain exact', () => {
  const {resolveRequestSelection} = bookingClient.exports;
  // The old generic markup must not force a Full Detail even if a stale button remains.
  assert.equal(resolveRequestSelection('Full Detail', true, null), 'Not sure yet');
  assert.equal(resolveRequestSelection('Gold', true, null), 'Not sure yet');
  assert.equal(resolveRequestSelection('Not sure yet', true, {service:'Silver'}), 'Silver');
  assert.equal(resolveRequestSelection('Not sure yet', true, {service:'Gold Monthly'}), 'Gold Monthly');
  assert.equal(resolveRequestSelection('Full Detail', false, {service:'Silver'}), 'Full Detail');
  assert.equal(resolveRequestSelection('Hand Wash', false, null), 'Hand Wash');
  assert.equal(resolveRequestSelection('__proto__', false, null), 'Not sure yet');
  assert.equal(resolveRequestSelection('', false, {service:'Gold'}), 'Not sure yet');
});

test('dealer inquiry fields travel only with dealer requests and preserve the ordinary submission contract', () => {
  const {buildSubmission} = bookingClient.exports;
  const dealer = buildSubmission({service:'Dealer / fleet care', size:'0', name:' Test ', vehicle:'Business fleet',
    business_name:' Example Auto ', vehicle_volume:' 20 vehicles/month ', services_needed:' Inside & out ', schedule:' Fridays '}, 'BL-TEST-DEALER001');
  assert.equal(dealer.business_name, 'Example Auto');
  assert.equal(dealer.vehicle_volume, '20 vehicles/month');
  assert.equal(dealer.services_needed, 'Inside & out');
  assert.equal(dealer.schedule, 'Fridays');
  const ordinary = buildSubmission({...dealer,service:'Gold'}, 'BL-TEST-GOLD0001');
  for (const field of ['business_name','vehicle_volume','services_needed','schedule']) assert.equal(Object.hasOwn(ordinary, field), false);
});

const ORIGIN = 'https://bubblelaneautospa.com';
const migrationRoot = new URL('../drizzle/', import.meta.url);
const schema = readdirSync(migrationRoot).filter(name => name.endsWith('.sql')).sort()
  .map(name => readFileSync(new URL(name, migrationRoot), 'utf8')).join('\n');

// The one-time cleanup of requests from before the 2026-12-09 release is marked done here, because
// several tests insert older-dated requests on purpose; its own test starts without the marker.
function fixture(t, { requestsCleared = true } = {}) {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec(schema);
  if (requestsCleared) sqlite.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(OLD_REQUESTS_MARKER, 'fixture');
  t.after(() => sqlite.close());
  function statement(sql, bindings = []) {
    const runSync = () => {
      const result = sqlite.prepare(sql).run(...bindings);
      return { success: true, meta: { changes: Number(result.changes) } };
    };
    return {
      bind(...values) { return statement(sql, values); },
      async first(column) {
        const row = sqlite.prepare(sql).get(...bindings);
        return row ? (column ? row[column] : { ...row }) : null;
      },
      async all() { return { results: sqlite.prepare(sql).all(...bindings).map(row => ({ ...row })), success: true }; },
      async run() { return runSync(); },
      runSync,
    };
  }
  const DB = {
    prepare: statement,
    async batch(statements) {
      sqlite.exec('BEGIN');
      try {
        // A D1 batch is one transaction; do not yield halfway through it.
        const results = statements.map(item => item.runSync());
        sqlite.exec('COMMIT');
        return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
  };
  const objects = new Map();
  const BUCKET = {
    async put(key, bytes) { objects.set(key, new Uint8Array(bytes)); return {}; },
    async delete(key) { objects.delete(key); },
    async get(key) {
      const bytes = objects.get(key);
      return bytes ? { body: bytes.slice(), size: bytes.length, httpEtag: '"fixture"' } : null;
    },
  };
  const env = {
    DB, BUCKET,
    ADMIN_OWNER_EMAIL: 'test@example.com',
    SESSION_SIGNING_KEY: 'test-only-signing-key-not-used-in-production-123456789',
    ASSETS: { fetch: async () => new Response('fixture asset') },
  };
  const pending = [];
  const ctx = { waitUntil: promise => pending.push(promise) };
  const drain = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  // Every test blocks unexpected outbound calls, including FormSubmit and push.
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected external network call in test'); });
  t.mock.method(console, 'warn', () => {});
  return { sqlite, env, ctx, drain, objects };
}

function request(path, { method = 'GET', data, body, owner = false, id = 'owner-stable-id', email = 'test@example.com', origin = ORIGIN, csrf, headers = {} } = {}) {
  const allHeaders = new Headers(headers);
  if (owner) {
    allHeaders.set('oai-authenticated-user-id', id);
    allHeaders.set('oai-authenticated-user-email', email);
  }
  if (method !== 'GET' && method !== 'HEAD') allHeaders.set('Origin', origin);
  if (csrf) allHeaders.set('X-CSRF-Token', csrf);
  if (data !== undefined) { allHeaders.set('Content-Type', 'application/json'); body = JSON.stringify(data); }
  return new Request(ORIGIN + path, { method, headers: allHeaders, body });
}

async function ownerSession(f) {
  const response = await handleRequest(request('/api/admin/session', { owner: true }), f.env, f.ctx);
  assert.equal(response.status, 200);
  return (await response.json()).csrfToken;
}

function booking(overrides = {}) {
  return {
    request_reference: 'BL-TEST-12345678', honey: '', name: 'Test Customer', phone: '3125550199',
    email: 'customer@example.com', service: 'Gold', size: '499', window: 'morning',
    vehicle: 'Test vehicle', date: '', notes: '', ...overrides,
  };
}

const dollars = cents => '$' + (cents / 100).toFixed(2);
test('owner revisions change public HTML, schema and booking estimates together, with holiday, availability and concurrency guards', async t=>{
  const f=fixture(t),csrf=await ownerSession(f);
  const call=(path,options={})=>handleRequest(request(path,options),f.env,f.ctx);
  const {config,revision}=await (await call('/api/admin/business',{owner:true})).json();
  const day='2027-01-06';
  config.services.Gold.price=6187;config.extras.suv=731;config.services['Engine Wash'].enabled=false;
  config.holidays=[day];config.hours[1]={open:'10:30',close:'14:15'};config.offers.BUBBLE10.percent=15;
  const save={method:'PUT',owner:true,csrf,data:{config,revision}};
  assert.equal((await call('/api/admin/business',save)).status,200);
  assert.equal((await call('/api/admin/business',save)).status,409);
  const audit=await (await call('/api/admin/business',{owner:true})).json();
  assert.ok(audit.history[0].changedBy.includes('owner-stable-id'));
  const homepage=await (await call('/')).text();
  assert.ok(homepage.includes('$61.87'));assert.ok(homepage.includes('10:30am–2:15pm'));assert.ok(homepage.includes(day));
  const ld=Array.from(homepage.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g),m=>JSON.parse(m[1]));
  const schema=JSON.stringify(ld);assert.ok(schema.includes('"61.87"'));assert.ok(schema.includes('specialOpeningHoursSpecification'));
  assert.ok(!homepage.includes('value="Engine Wash"'));assert.ok(!homepage.includes('[[price:'));
  const make=data=>call('/api/bookings',{method:'POST',data:booking(data)});
  assert.equal((await make({service:'Engine Wash'})).status,400);
  assert.equal((await make({date:day})).status,400);
  const result=validateBooking(booking({coupon:'BUBBLE10',date:'2027-01-04'}),'2026-12-01',audit.config);
  assert.match(result.menuEstimate,/\$58\.80/);assert.match(result.preferredTime,/10:30am–12pm/);
  config.offers.BUBBLE10.enabled=false;
  assert.throws(()=>validateBooking(booking({coupon:'BUBBLE10'}),'2026-12-01',config),/unavailable/);
});
test('daily close starts empty, stores exact cents/counts and protects concurrent edits',async t=>{
  const f=fixture(t),csrf=await ownerSession(f);
  const path='/api/admin/close?day=2026-01-11';
  const call=(method,data)=>handleRequest(request(path,{owner:true,csrf,method,data}),f.env,f.ctx);
  assert.equal((await (await call('GET')).json()).entry,null);
  const data={day:'2026-01-11',gross:6500,payments:2,cash:3000,card:3500,tips:250,packages:{Silver:2},revision:0};
  assert.equal((await call('PUT',{...data,card:2})).status,400);
  assert.equal((await call('PUT',data)).status,200);
  assert.equal((await call('PUT',data)).status,409);
  const {entry}=await (await call('GET')).json();
  assert.equal(entry.gross,6500);assert.deepEqual(entry.packages,{Silver:2});
  assert.equal((await call('PUT',{...data,revision:entry.revision,tips:300})).status,200);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM daily_close').get().n,1);
});
test('headlight package links, form prices and stored estimates agree for both lenses', () => {
  const page = readFileSync(new URL('../site/headlight-restoration/index.html', import.meta.url), 'utf8');
  const home = requestDialog;
  for (const [service, amount] of [['Mini Headlight Polish', 4999], ['Regular Headlight Restoration', 5999]]) {
    assert.ok(page.includes('/?service=' + encodeURIComponent(service) + '#request'));
    assert.ok(home.includes('<option value="' + service + '">'));
    for (const size of ['0', '499', '999']) {
      assert.equal(getQuote(service, size).amount, amount);
      assert.equal(getQuote(service, size).qualifier, 'Both front headlights');
      const input = booking({service, size, menu_estimate:'$0.00'});
      assert.equal(validateBooking(input).menuEstimate, dollars(amount) + ' for both headlights');
      for (const coupon of ['BUBBLE10','BUBBLE20']) {
        assert.ok(getQuote(service, size, coupon).couponError);
        assert.throws(() => validateBooking({...input, coupon}), error => error.status === 400);
      }
    }
  }
});
// Fixed cent values cover all eligible services and vehicle sizes; totals are not derived from application helpers.
const singleVisitOfferCases = [
  ['Basic Express', '0', 999, 100, 899],
  ['Basic Express', '499', 999, 100, 899],
  ['Basic Express', '999', 999, 100, 899],
  ['Ultimate Express', '0', 1999, 200, 1799],
  ['Ultimate Express', '499', 1999, 200, 1799],
  ['Ultimate Express', '999', 1999, 200, 1799],
  ['Silver', '0', 3499, 350, 3149],
  ['Silver', '499', 3998, 400, 3598],
  ['Silver', '999', 4498, 450, 4048],
  ['Gold', '0', 4999, 500, 4499],
  ['Gold', '499', 5498, 550, 4948],
  ['Gold', '999', 5998, 600, 5398],
  ['Diamond', '0', 6999, 700, 6299],
  ['Diamond', '499', 7498, 750, 6748],
  ['Diamond', '999', 7998, 800, 7198],
  ['Full Detail', '0', 24999, 2500, 22499],
  ['Full Detail', '499', 24999, 2500, 22499],
  ['Full Detail', '999', 24999, 2500, 22499],
];
const monthlyOfferCases = [
  ['Basic Monthly', 1999, 400, 1599, 'exterior'],
  ['Ultimate Monthly', 3499, 700, 2799, 'exterior'],
  ['Silver Monthly', 8999, 1800, 7199, 'inside-out'],
  ['Gold Monthly', 12999, 2600, 10399, 'inside-out'],
  ['Diamond Monthly', 17999, 3600, 14399, 'inside-out'],
];
const appointmentServices = ['Window Tint'];

test('verified custom-domain aliases work after dispatch normalization while foreign origins remain blocked', () => {
  for (const origin of ['https://bubblelaneautospa.com', 'https://www.bubblelaneautospa.com', 'https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site']) {
    assert.doesNotThrow(() => sameOrigin(request('/api/bookings', {method:'POST', origin})));
  }
  for (const origin of ['https://evil.example', 'https://attacker.bubblelaneautospa.com', 'https://www.bubblelaneautospa.com.evil.example']) {
    assert.throws(() => sameOrigin(request('/api/bookings', {method:'POST', origin})), error => error.status === 403);
  }
  assert.throws(() => sameOrigin(request('/api/bookings', {method:'POST', origin:'https://www.bubblelaneautospa.com', headers:{'Sec-Fetch-Site':'cross-site'}})), error => error.status === 403);
});

test('dashboard staff can use only their assigned screens; revocation and request transitions take effect immediately', async t => {
  const f = fixture(t);
  const ownerToken = await ownerSession(f);
  const call = (path, options) => handleRequest(request(path, options), f.env, f.ctx);
  const grant = async (email,role) => {
    const reply = await call('/api/admin/staff', {method:'PUT',owner:true,csrf:ownerToken,data:{email,role}});
    assert.equal(reply.status,200);
    const identity = {owner:true,email,id:role+'-test-id'};
    const session = await (await call('/api/admin/session',identity)).json();
    assert.equal(session.role,role); assert.equal(session.owner,false);
    return {...identity,csrf:session.csrfToken};
  };
  const manager = await grant('mgr@example.com','manager');
  const attendant = await grant('booth@example.com','attendant');
  for (const actor of [manager,attendant]) {
    assert.equal((await call('/admin/',actor)).status,200);
    for (const path of ['/admin/photos','/api/admin/photos','/api/admin/business','/api/admin/close','/api/admin/staff']) {
      const denied = await call(path,actor); assert.equal(denied.status,403,path);
      assert.match(denied.headers.get('X-Robots-Tag'),/noindex/);
    }
  }
  assert.equal((await call('/api/admin/bookings',attendant)).status,403);
  assert.equal((await call('/api/admin/bookings',manager)).status,200);
  const item = booking();
  assert.equal((await call('/api/bookings',{method:'POST',data:item})).status,201);
  const path = '/api/admin/bookings/'+item.request_reference;
  const change = (actor,data) => call(path,{...actor,method:'PATCH',data});
  assert.equal((await change(attendant,{status:'contacted'})).status,403);
  assert.equal((await change({...manager,csrf:ownerToken},{status:'contacted'})).status,403);
  assert.equal((await change(manager,{status:'contacted',expectedStatus:'new'})).status,200);
  const firstReply = f.sqlite.prepare('SELECT contacted_at FROM bookings WHERE id=?').get(item.request_reference).contacted_at;
  assert.ok(Number.isFinite(Date.parse(firstReply)));
  assert.equal((await change(manager,{status:'booked',expectedStatus:'new'})).status,409);
  assert.equal((await change(manager,{status:'lost'})).status,400);
  assert.equal((await change(manager,{status:'lost',lostReason:'Customer changed plans',expectedStatus:'contacted'})).status,200);
  const saved = (await (await call('/api/admin/bookings',manager)).json()).bookings[0];
  assert.equal(saved.contactedAt,firstReply); assert.equal(saved.lostReason,'Customer changed plans');
  assert.equal((await call(path+'/email-receipt',{...manager,method:'POST',data:{}})).status,403);
  assert.equal((await call('/api/admin/staff',{method:'DELETE',owner:true,csrf:ownerToken,data:{email:manager.email}})).status,200);
  assert.equal((await call('/api/admin/bookings',manager)).status,403);
  await f.drain();
});

test('owner bootstrap requires configured identity, then pins the stable Sites user ID', async t => {
  const f = fixture(t);
  assert.equal((await handleRequest(request('/api/admin/bookings'), f.env, f.ctx)).status, 401);
  assert.equal((await handleRequest(request('/api/admin/session', { owner: true, email: 'stranger@example.com' }), f.env, f.ctx)).status, 403);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM owner').get().n, 0);
  await ownerSession(f);
  assert.equal(f.sqlite.prepare('SELECT user_id FROM owner').get().user_id, 'owner-stable-id');
  assert.equal((await handleRequest(request('/api/admin/session', { owner: true, id: 'different-id' }), f.env, f.ctx)).status, 403);
  assert.equal((await requireOwner(request('/admin/', { owner: true, email: 'changed-email@example.com' }), f.env)).id, 'owner-stable-id');
});

test('saved push-provider counts are owner-only, exclude other owners and never expose subscription credentials', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const vapid = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  f.env.VAPID_PUBLIC_KEY = Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url');
  f.env.VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey('jwk',vapid.privateKey)).d;
  const receiver = createECDH('prime256v1'); receiver.generateKeys();
  const keys = {p256dh:receiver.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')};
  const subscription = (host, suffix) => ({endpoint:'https://' + host + '/PRIVATE_ENDPOINT_' + suffix,expirationTime:null,keys});
  const save = (id, owner, value) => f.sqlite.prepare('INSERT INTO push_subscriptions (id,owner_id,subscription,created_at) VALUES (?,?,?,?)')
    .run(id,owner,JSON.stringify(value),new Date().toISOString());
  save('apple-1','owner-stable-id',subscription('web.push.apple.com','APPLE1'));
  save('google-1','owner-stable-id',subscription('fcm.googleapis.com','GOOGLE1'));
  save('google-2','owner-stable-id',subscription('fcm.googleapis.com','GOOGLE2'));
  save('mozilla-1','owner-stable-id',subscription('updates.push.services.mozilla.com','MOZILLA1'));
  save('microsoft-1','owner-stable-id',subscription('wns2.notify.windows.com','MICROSOFT1'));
  save('broken-1','owner-stable-id',{endpoint:'PRIVATE_INVALID_ENDPOINT'});
  save('foreign-apple','another-owner',subscription('web.push.apple.com','FOREIGN'));
  const expected = {total:6,apple:1,google:2,mozilla:1,microsoft:1,unavailable:1};
  function assertPrivateCounts(value, counts) {
    assert.deepEqual(value.registrations,counts);
    const serialized = JSON.stringify(value);
    for (const secret of ['PRIVATE_',keys.p256dh,keys.auth,f.env.VAPID_PRIVATE_KEY]) assert.equal(serialized.includes(secret),false);
    assert.doesNotMatch(serialized,/"(?:endpoint|subscription|keys|owner_id)"/);
  }
  const session = await handleRequest(request('/api/admin/session',{owner:true}),f.env,f.ctx);
  assert.equal(session.status,200);
  const data = await session.json();
  assertPrivateCounts(data.notifications,expected);
  assert.equal(data.notifications.publicKey,f.env.VAPID_PUBLIC_KEY,'The existing public VAPID key is still required for registration.');
  for (const options of [{},{owner:true,id:'another-owner'}]) {
    const denied = await handleRequest(request('/api/admin/session',options),f.env,f.ctx);
    assert.ok([401,403].includes(denied.status));
    assert.equal('notifications' in await denied.json(),false);
  }
  const apple = subscription('web.push.apple.com','APPLE2');
  const deniedWrite = await handleRequest(request('/api/admin/push/subscribe',{owner:true,method:'POST',data:{subscription:apple}}),f.env,f.ctx);
  assert.equal(deniedWrite.status,403);
  const added = await handleRequest(request('/api/admin/push/subscribe',{owner:true,csrf,method:'POST',data:{subscription:apple}}),f.env,f.ctx);
  assert.equal(added.status,200);
  assertPrivateCounts(await added.json(),{...expected,total:7,apple:2});
  const removed = await handleRequest(request('/api/admin/push/unsubscribe',{owner:true,csrf,method:'POST',data:{endpoint:apple.endpoint}}),f.env,f.ctx);
  assert.equal(removed.status,200);
  assertPrivateCounts(await removed.json(),expected);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS count FROM push_subscriptions WHERE owner_id = ?').get('another-owner').count,1);
});

test('owner mutations enforce identity-bound CSRF and reject cross-origin requests', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const mutate = options => handleRequest(request('/api/admin/photos/reorder', {
    owner: true, method: 'POST', data: { ids: [] }, ...options,
  }), f.env, f.ctx);
  assert.equal((await mutate({})).status, 403);
  assert.equal((await mutate({ csrf, origin: 'https://evil.example' })).status, 403);
  assert.equal((await mutate({ csrf, headers: { 'Sec-Fetch-Site': 'cross-site' } })).status, 403);
  const foreignToken = await csrfToken('another-user-id', f.env);
  assert.equal((await mutate({ csrf: foreignToken })).status, 403);
  assert.equal((await mutate({ csrf })).status, 200);
  const expired = '1000000000.' + csrf.split('.')[1];
  await assert.rejects(checkCSRF(request('/api/admin/photos', { method: 'POST', csrf: expired }), 'owner-stable-id', f.env), error => error.status === 403);
});

test('server prices preserve Gold SUV, detail starting price and express size rules', () => {
  assert.equal(validateBooking(booking(), '2026-11-25').menuEstimate, '$54.98');
  assert.equal(validateBooking(booking({ service: 'Full Detail', size: '999' }), '2026-11-25').menuEstimate, 'From $249.99');
  assert.equal(validateBooking(booking({ service: 'Basic Express', size: '999' }), '2026-11-25').menuEstimate, '$9.99');
  assert.equal(validateBooking(booking({ service: 'Ultimate Express', size: '499' }), '2026-11-25').menuEstimate, '$19.99');
  assert.equal(validateBooking(booking({ service: 'Hand Wash' }), '2026-11-25').menuEstimate, 'From $39.99');
  assert.throws(() => validateBooking(booking({ service: '__proto__' }), '2026-11-25'));
});

test('Hand Wash has a starting price while unpriced requests retain truthful inquiry labels', () => {
  const labels = {
    'Hand Wash': 'From $39.99',
    'Monthly passes': 'Choose a monthly plan',
    'Dealer / fleet care': 'Business care inquiry',
    'Not sure yet': 'We’ll help you choose',
  };
  for (const [service, label] of Object.entries(labels)) {
    const result = validateBooking(booking({ service }), '2026-11-25');
    assert.equal(result.menuEstimate, label);
    if (service !== 'Hand Wash') assert.equal(getQuote(service, '499').display, label);
  }
  for (const service of appointmentServices) {
    assert.equal(validateBooking(booking({ service }), '2026-11-25').menuEstimate, service === 'Window Tint' ? 'From $349.00' : 'Appointment care inquiry');
    const quote = getQuote(service, '499');
    assert.equal(quote.service, service);
    assert.equal(quote.kind, 'inquiry');
    assert.equal(quote.amount, service === 'Window Tint' ? 34900 : null);
    assert.doesNotMatch(quote.display, /quote/i);
  }
});

test('retired spray bundles and stale add-ons cannot create a booking',()=>{
  for(const service of ['Hand wash + spray-on ceramic finish','Tunnel wash + spray-on ceramic finish','Spray-on Ceramic Finish']){
    assert.throws(()=>validateBooking(booking({service})),/available service/);
  }
  assert.throws(()=>validateBooking(booking({service:'Hand Wash',ceramic_addon:true})),/offer has changed/);
});
test('premium hand wash has the same total for every size and excludes the first-visit coupon',()=>{
  const service='Premium Hand Wash';
  for(const size of ['0','499','999']){
    const quote=getQuote(service,size,'');
    assert.equal(quote.amount,5999);
    assert.equal(quote.display,'$59.99 total');
    assert.match(quote.scope,/3D Wash N Wax car shampoo, followed by a ceramic wash/);
    const saved=validateBooking(booking({service,size,price:1,menu_estimate:'$0.01'}));
    assert.equal(saved.menuEstimate,quote.display);
    assert.equal(saved.service,service);
  }
  assert.throws(()=>validateBooking(booking({service,coupon:'BUBBLE10'})),/only to single-visit/);
  assert.match(getQuote(service,'499','BUBBLE10').couponError,/only to a first single-visit/);
});

test('engine add-on starts at the quoted amount and requires the current notice',()=>{
  assert.throws(()=>validateBooking(booking({service:'Engine Wash'})),/add-on/);
  for(const notice of [undefined,true,'old-version']) assert.throws(()=>validateBooking(booking({engine_addon:true,engine_notice:notice})),/acknowledge/);
  assert.throws(()=>validateBooking(booking({service:'Window Tint',engine_addon:true,engine_notice:engineNotice.version})),/available wash/);
  for(const [service,size,coupon,total] of [['Hand Wash','0','',6998],['Premium Hand Wash','999','',8998],['Gold','499','BUBBLE10',7947]]) {
    const quote=getQuote(service,size,coupon,true);
    assert.equal(quote.amount,total);
    assert.match(quote.display,/^From/);
    const saved=validateBooking(booking({service,size,coupon,engine_addon:true,engine_notice:engineNotice.version}));
    assert(saved.menuEstimate.startsWith(quote.display));
    assert(saved.menuEstimate.includes('engine-bay cleaning from $29.99'));
    assert(saved.notes.includes(engineNotice.version));
  }
});

test('blank coupon preserves existing booking values and shape exactly', () => {
  const expected = validateBooking(booking({ notes: 'Please call before arrival.' }), '2026-11-25');
  for (const coupon of ['', '   ']) {
    assert.deepEqual(validateBooking(booking({ notes: 'Please call before arrival.', coupon }), '2026-11-25'), expected);
  }
  assert.equal(expected.menuEstimate, '$54.98');
  assert.equal(expected.notes, 'Please call before arrival.');
  assert.equal(Object.hasOwn(expected, 'coupon'), false);
});

test('BUBBLE10 browser and server prices agree for first wash or detail visits with cent rounding', () => {
  for (const [service, size, regular, discount, final] of singleVisitOfferCases) {
    const startingPrice = service === 'Full Detail';
    const result = validateBooking(booking({ service, size, coupon: '  bubble10  ', notes: 'Clean the mats.',
      price: 1, discount: 999999, menu_estimate: '$0.01' }), '2026-11-25');
    assert.equal(result.menuEstimate, `${startingPrice ? 'From ' : ''}${dollars(final)} with BUBBLE10 (regular ${startingPrice ? 'from ' : ''}${dollars(regular)}; save ${dollars(discount)})`);
    assert.ok(result.notes.startsWith('Clean the mats.\n\nBUBBLE10 first-visit wash or detail 10% offer'));
    assert.ok(result.notes.includes(`regular ${startingPrice ? 'from ' : ''}${dollars(regular)}; discount ${dollars(discount)}; estimated total ${startingPrice ? 'from ' : ''}${dollars(final)}`));
    assert.match(result.notes, /excludes add-ons/);
    assert.match(result.notes, /Staff confirms first-visit eligibility at check-in at the spa/);
    assert.match(result.notes, /Offers cannot be combined/);
    assert.match(result.notes, /Google reviews and photos are optional and are never required for a discount/);
    assert.doesNotMatch(result.notes, /return-visit|BUBBLE15/);
    if (startingPrice) assert.match(result.notes, /starting price; staff confirms final detail scope and price/);
    assert.equal(validateBooking(booking({ service, size }), '2026-11-25').menuEstimate, `${startingPrice ? 'From ' : ''}${dollars(regular)}`);
    const quote = getQuote(service, size, ' bubble10 ');
    assert.equal(quote.regularAmount, regular);
    assert.equal(quote.discount, discount);
    assert.equal(quote.amount, final);
    assert.equal(quote.coupon, 'BUBBLE10');
    assert.equal(quote.couponError, '');
    assert.equal(quote.isStartingPrice, startingPrice);
    assert.equal(getQuote(service, size).amount, regular);
  }
});

test('BUBBLE20 covers all five first months and qualifies larger Inside & Out rates without adding daily size fees', () => {
  for (const [service, regular, discount, final, plan] of monthlyOfferCases) {
    for (const size of ['0', '499', '999']) {
      const largerMonthly = plan === 'inside-out' && size !== '0';
      const ordinary = validateBooking(booking({ service, size, notes: 'Please explain my plan.' }), '2026-11-25');
      assert.equal(ordinary.menuEstimate, `${largerMonthly ? 'From ' : ''}${dollars(regular)}/month`);
      assert.ok(ordinary.notes.startsWith('Please explain my plan.\n\nMembership plan: ' + service));
      assert.deepEqual(validateBooking(booking({ service, size, notes: 'Please explain my plan.', coupon: ' ' }), '2026-11-25'), ordinary);
      const result = validateBooking(booking({ service, size, coupon: '  bubble20  ', notes: 'Please explain my plan.',
        price: 1, discount: 999999, menu_estimate: '$0.01', monthly_rate: 1 }), '2026-11-25');
      assert.equal(result.menuEstimate, `${largerMonthly ? 'From ' : ''}${dollars(final)} first month with BUBBLE20; then ${largerMonthly ? 'from ' : ''}${dollars(regular)}/month`);
      assert.ok(result.notes.startsWith('Please explain my plan.\n\nBUBBLE20 new-member first-month 20% offer'));
      assert.ok(result.notes.includes(`first-month savings ${dollars(discount)}${largerMonthly ? ' on the sedan base rate' : ''}; first-month estimate ${largerMonthly ? 'from ' : ''}${dollars(final)}`));
      assert.ok(result.notes.includes(`After the first month, the regular ${largerMonthly ? 'sedan base ' : ''}rate is ${dollars(regular)}/month`));
      assert.match(result.notes, /Staff confirms new-member eligibility and plan details at the spa/);
      assert.match(result.notes, /Membership activation and payment take place at the spa/);
      assert.match(result.notes, /request only; it does not enroll members or start automatic billing/);
      assert.match(result.notes, /One vehicle per membership/);
      assert.match(result.notes, /Once activated at the spa, the membership auto-renews monthly until canceled/);
      assert.match(result.notes, /Google reviews and photos are optional and are never required for a discount/);
      const allowance = plan === 'exterior' ? /Exterior unlimited washes, maximum one wash per day/ : /Inside & Out, 4 visits per billing month, maximum one visit per day; unused visits do not roll over/;
      assert.match(result.notes, allowance);
      assert.match(ordinary.notes, allowance);
      if (largerMonthly) {
        assert.match(result.notes, /larger-vehicle monthly rate and any first-month offer total are confirmed at spa sign-up before activation/);
        assert.match(ordinary.notes, /no single-visit size supplement has been added/);
      }
      const quote = getQuote(service, size, ' bubble20 ');
      assert.equal(quote.regularAmount, regular);
      assert.equal(quote.discount, discount);
      assert.equal(quote.amount, final);
      assert.equal(quote.supplement, 0);
      assert.equal(quote.period, 'month');
      assert.equal(quote.coupon, 'BUBBLE20');
      assert.equal(quote.couponError, '');
      assert.equal(quote.isStartingPrice, largerMonthly);
      assert.equal(getQuote(service, size).display, `${largerMonthly ? 'From ' : ''}${dollars(regular)}/month`);
    }
  }
});

test('unknown or ineligible coupons fail clearly before any booking is saved', async t => {
  const f = fixture(t);
  for (const coupon of ['FREE100', 'BUBBLE15', 'BUBBLE20\nFREE100', 'BUBBLE10 BUBBLE20', ['BUBBLE10', 'BUBBLE20'], 20, null, {}]) {
    assert.throws(() => validateBooking(booking({ coupon }), '2026-11-25'), error => error.status === 400 && /coupon/i.test(error.message));
  }
  for (const service of [...new Set(singleVisitOfferCases.map(item => item[0])), ...monthlyOfferCases.map(item => item[0])]) {
    const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking({ service, coupon: 'BUBBLE15' }) }), f.env, f.ctx);
    assert.equal(response.status, 400);
    assert.match((await response.json()).error, /not recognized/);
    assert.ok(getQuote(service, '0', 'BUBBLE15').couponError);
    assert.equal(getQuote(service, '0', 'BUBBLE15').discount, 0);
  }
  const invalidCases = [
    ['BUBBLE20', ['Basic Express', 'Ultimate Express', 'Silver', 'Gold', 'Diamond', 'Full Detail', 'Hand Wash', 'Monthly passes', 'Dealer / fleet care', 'Not sure yet', ...appointmentServices], /only to the first month/, /BUBBLE10/],
    ['BUBBLE10', [...monthlyOfferCases.map(item => item[0]), 'Hand Wash', 'Monthly passes', 'Dealer / fleet care', 'Not sure yet', ...appointmentServices], /only to single-visit/, /BUBBLE20/],
  ];
  for (const [coupon, services, restriction, guidance] of invalidCases) {
    for (const service of services) {
      const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking({ service, coupon }) }), f.env, f.ctx);
      assert.equal(response.status, 400);
      const error = (await response.json()).error;
      assert.match(error, restriction);
      assert.match(error, guidance);
      assert.ok(getQuote(service, '499', coupon).couponError);
      assert.equal(getQuote(service, '499', coupon).discount, 0);
    }
  }
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 0);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM rate_limits').get().n, 0);
});

test('BUBBLE10 first-visit estimate and eligibility notes reach durable inbox and notification once', async t => {
  const f = fixture(t);
  let notifications = 0;
  let notified;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    // The booking must already exist before any external notification is attempted.
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
    notified = JSON.parse(options.body); notifications++;
    return Response.json({ success: 'true', message: 'The form was submitted successfully.' });
  });
  const data = booking({ coupon: 'bubble10', notes: 'First visit with my SUV.' });
  const submit = payload => handleRequest(request('/api/bookings', { method: 'POST', data: payload }), f.env, f.ctx);
  assert.equal((await submit(data)).status, 201);
  await f.drain();
  const saved = f.sqlite.prepare('SELECT menu_estimate, notes FROM bookings').get();
  assert.equal(saved.menu_estimate, '$49.48 with BUBBLE10 (regular $54.98; save $5.50)');
  assert.match(saved.notes, /^First visit with my SUV\.\n\nBUBBLE10/);
  assert.match(saved.notes, /first-visit eligibility at check-in/);
  assert.match(saved.notes, /Google reviews and photos are optional and are never required for a discount/);
  assert.doesNotMatch(saved.notes, /return-visit/);
  assert.equal(notified.menu_estimate, saved.menu_estimate);
  assert.equal(notified.notes, saved.notes);
  await ownerSession(f);
  const inbox = await (await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx)).json();
  assert.equal(inbox.bookings[0].menuEstimate, saved.menu_estimate);
  assert.equal(inbox.bookings[0].notes, saved.notes);
  assert.equal((await submit({ ...data, coupon: ' BUBBLE10 ' })).status, 200);
  assert.equal((await submit({ ...data, coupon: '' })).status, 409);
  await f.drain();
  assert.equal(notifications, 1);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
});

test('discounted Full Detail keeps starting-price and scope qualifications in saved booking and notification', async t => {
  const f = fixture(t);
  let notified;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    notified = JSON.parse(options.body);
    assert.ok(f.sqlite.prepare('SELECT id FROM bookings WHERE id = ?').get(notified.request_reference));
    return Response.json({ success: 'true', message: 'The form was submitted successfully.' });
  });
  const data = booking({ service: 'Full Detail', size: '999', coupon: 'BUBBLE10' });
  const submit = payload => handleRequest(request('/api/bookings', { method: 'POST', data: payload }), f.env, f.ctx);
  assert.equal((await submit(data)).status, 201);
  await f.drain();
  const saved = f.sqlite.prepare('SELECT service, menu_estimate, notes FROM bookings').get();
  assert.equal(saved.service, 'Full Detail');
  assert.equal(saved.menu_estimate, 'From $224.99 with BUBBLE10 (regular from $249.99; save $25.00)');
  assert.match(saved.notes, /Full Detail is a starting price; staff confirms final detail scope and price before work begins/);
  assert.match(saved.notes, /Google reviews and photos are optional and are never required for a discount/);
  assert.equal(notified.menu_estimate, saved.menu_estimate);
  assert.equal(notified.notes, saved.notes);
  assert.equal((await submit({ ...data, coupon: ' bubble10 ' })).status, 200);
  assert.equal((await submit({ ...data, coupon: '' })).status, 409);
  await ownerSession(f);
  const inbox = await (await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx)).json();
  assert.equal(inbox.bookings[0].menuEstimate, saved.menu_estimate);
  assert.equal(inbox.bookings[0].notes, saved.notes);
});

test('each monthly plan and first-month offer persist through inbox, notification and safe retries', async t => {
  const f = fixture(t);
  const notifications = new Map();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    const payload = JSON.parse(options.body);
    const saved = f.sqlite.prepare('SELECT service, menu_estimate, notes FROM bookings WHERE id = ?').get(payload.request_reference);
    assert.ok(saved, 'The selected plan must be saved before notification.');
    assert.equal(payload.service, saved.service);
    assert.equal(payload.menu_estimate, saved.menu_estimate);
    assert.equal(payload.notes, saved.notes);
    assert.match(payload.appointment_status, /Request only/);
    assert.doesNotMatch(payload.appointment_status, /quote/i);
    assert.equal(notifications.has(payload.request_reference), false);
    notifications.set(payload.request_reference, payload);
    return Response.json({ success: 'true', message: 'The form was submitted successfully.' });
  });
  const submit = payload => handleRequest(request('/api/bookings', { method: 'POST', data: payload }), f.env, f.ctx);
  const expected = new Map();
  for (const [index, [service, regular, , firstMonth, plan]] of monthlyOfferCases.entries()) {
    for (const discounted of [false, true]) {
      const id = `BL-MONTHLY-${index}-${discounted ? 'OFFER' : 'REGULAR'}`;
      const data = booking({ request_reference: id, service, size: '999', coupon: discounted ? ' bubble20 ' : '', notes: 'Plan request from a pickup owner.' });
      const largerMonthly = plan === 'inside-out';
      const menuEstimate = discounted
        ? `${largerMonthly ? 'From ' : ''}${dollars(firstMonth)} first month with BUBBLE20; then ${largerMonthly ? 'from ' : ''}${dollars(regular)}/month`
        : `${largerMonthly ? 'From ' : ''}${dollars(regular)}/month`;
      const responses = await Promise.all([submit(data), submit({ ...data, coupon: discounted ? 'BUBBLE20' : '   ' })]);
      for (const response of responses) assert.ok([200, 201].includes(response.status));
      await f.drain();
      const saved = f.sqlite.prepare('SELECT service, menu_estimate, notes, vehicle_size FROM bookings WHERE id = ?').get(id);
      assert.equal(saved.service, service);
      assert.equal(saved.menu_estimate, menuEstimate);
      assert.equal(saved.vehicle_size, '3-row / pickup / van');
      if (discounted) {
        assert.match(saved.notes, /new-member eligibility/);
      }
      assert.match(saved.notes, /activation and payment take place at the spa/);
      assert.match(saved.notes, /does not enroll members or start automatic billing/);
      assert.match(saved.notes, /auto-renews monthly until canceled/);
      if (largerMonthly) {
        assert.match(saved.notes, /Inside & Out, 4 visits per billing month/);
        assert.match(saved.notes, /larger-vehicle monthly rate.*before activation/);
      } else assert.match(saved.notes, /Exterior unlimited washes, maximum one wash per day/);
      assert.equal((await submit(data)).status, 200);
      const otherPlan = monthlyOfferCases[(index + 1) % monthlyOfferCases.length][0];
      assert.equal((await submit({ ...data, service: otherPlan })).status, 409);
      assert.equal((await submit({ ...data, coupon: discounted ? '' : 'BUBBLE20' })).status, 409);
      expected.set(id, { service, menuEstimate, notes: saved.notes });
    }
  }
  await f.drain();
  await ownerSession(f);
  const inbox = await (await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx)).json();
  assert.equal(inbox.bookings.length, 10);
  for (const saved of inbox.bookings) {
    const wanted = expected.get(saved.id);
    assert.ok(wanted);
    assert.equal(saved.service, wanted.service);
    assert.equal(saved.menuEstimate, wanted.menuEstimate);
    assert.equal(saved.notes, wanted.notes);
  }
  assert.equal(notifications.size, 10);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 10);
});

test('Monday (closed), past, invalid-calendar and excessive-future dates are rejected', () => {
  for (const date of ['2026-11-30', '2026-11-23', '2027-02-30', '2028-01-01']) {
    assert.throws(() => validateBooking(booking({ date }), '2026-11-25'), error => error.status === 400);
  }
  assert.equal(validateBooking(booking({ date: '2026-11-25' }), '2026-11-25').preferredDate, '2026-11-25');
});

test('concurrent duplicate submissions save once and notify once; changed retries conflict', async t => {
  const f = fixture(t);
  let notifications = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    assert.equal(options.headers.Referer, ORIGIN + '/');
    assert.equal(options.headers.Origin, ORIGIN);
    assert.equal(options.redirect, 'manual');
    assert.equal(JSON.parse(options.body).menu_estimate, '$54.98');
    notifications++;
    return Response.json({ success: 'true', message: 'The form was submitted successfully.' });
  });
  const submit = data => handleRequest(request('/api/bookings', { method: 'POST', data }), f.env, f.ctx);
  const responses = await Promise.all([submit(booking()), submit(booking())]);
  for (const response of responses) assert.ok([200, 201].includes(response.status));
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
  assert.equal(notifications, 1);
  assert.equal((await submit(booking())).status, 200);
  assert.equal((await submit(booking({ service: 'Diamond' }))).status, 409);
  assert.equal(notifications, 1);
  assert.equal(f.sqlite.prepare('SELECT email_status FROM bookings').get().email_status, 'accepted');
  f.sqlite.prepare("UPDATE bookings SET push_status = 'accepted'").run();
  const inbox = await handleRequest(request('/api/admin/bookings', {owner:true}), f.env, f.ctx);
  const label = (await inbox.json()).bookings[0].notificationStatus;
  assert.match(label, /Email provider accepted — inbox receipt not confirmed/);
  assert.match(label, /Push provider accepted — device receipt not confirmed/);
  assert.equal((await handleRequest(request('/api/bookings', { method: 'POST', data: booking(), origin: 'https://evil.example' }), f.env, f.ctx)).status, 403);
});

test('customer success requires a matching backend reference, not a generic success flag', async () => {
  const {sendBooking} = bookingClient.exports;
  const payload = booking();
  for (const result of [
    {success:true},
    {success:true,reference:'BL-SOMEONE-ELSE'},
    {success:true,reference:123},
  ]) {
    await assert.rejects(sendBooking(payload, async () => Response.json(result)), error => error.code === 'invalid-response');
  }
  await assert.rejects(sendBooking(payload, async () => Response.json({success:true,reference:payload.request_reference},{status:503})), error => error.code === 'rejected');
  await assert.rejects(sendBooking(payload, async () => new Response('upstream error')), error => error.code === 'invalid-response');
  for (const status of [200,201]) {
    const result = await sendBooking(payload, async () => Response.json({success:true,reference:payload.request_reference},{status}));
    assert.equal(result.reference,payload.request_reference);
  }
});

test('a response lost after storage can retry with the same reference without a duplicate or second notification', async t => {
  const f = fixture(t), payload = booking({coupon:'BUBBLE10',notes:'Labeled local delivery test'});
  let notifications = 0;
  t.mock.method(globalThis,'fetch',async () => {notifications++;return Response.json({success:true});});
  const transport = (_url, options) => handleRequest(request('/api/bookings',{method:'POST',body:options.body,headers:options.headers}),f.env,f.ctx);
  const {sendBooking} = bookingClient.exports;
  await assert.rejects(sendBooking(payload,async (url, options) => {
    const response = await transport(url,options);
    assert.equal(response.status,201);
    throw new TypeError('Simulated network loss after persistence');
  }), error => error.code === 'network');
  await f.drain();
  const retry = await sendBooking(payload,transport);
  assert.equal(retry.reference,payload.request_reference);
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n,1);
  assert.equal(notifications,1);
  const saved = f.sqlite.prepare('SELECT menu_estimate, notes FROM bookings').get();
  assert.match(saved.menu_estimate,/\$49\.48/);
  assert.match(saved.notes,/Labeled local delivery test/);
  assert.match(saved.notes,/BUBBLE10/);
  assert.equal(f.sqlite.prepare("SELECT count FROM conversion_counts WHERE event = 'request_success'").get().count,1);
});

test('database rejection never returns customer success or sends an owner notification', async t => {
  const f = fixture(t);
  let notifications = 0;
  t.mock.method(globalThis,'fetch',async () => {notifications++;return Response.json({success:true});});
  t.mock.method(console,'error',() => {});
  const prepare = f.env.DB.prepare;
  f.env.DB.prepare = sql => {
    if (sql.startsWith('INSERT OR IGNORE INTO bookings')) throw new Error('Simulated storage failure');
    return prepare(sql);
  };
  const response = await handleRequest(request('/api/bookings',{method:'POST',data:booking()}),f.env,f.ctx);
  assert.equal(response.status,503);
  assert.equal((await response.json()).success,undefined);
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n,0);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM conversion_counts').get().n,0);
  assert.equal(notifications,0);
});

test('one accepted push cannot mask a failed second device in the owner inbox', async t => {
  const f = fixture(t);
  await ownerSession(f);
  const vapid = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  f.env.VAPID_PUBLIC_KEY = Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url');
  f.env.VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey('jwk',vapid.privateKey)).d;
  const receiver = createECDH('prime256v1'); receiver.generateKeys();
  for (const id of ['accepted-browser','expired-browser']) {
    const subscription = {endpoint:'https://fcm.googleapis.com/fcm/send/'+id,expirationTime:null,
      keys:{p256dh:receiver.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
    f.sqlite.prepare('INSERT INTO push_subscriptions (id, owner_id, subscription, created_at) VALUES (?, ?, ?, ?)')
      .run(id,'owner-stable-id',JSON.stringify(subscription),new Date().toISOString());
  }
  t.mock.method(globalThis,'fetch',async url => url.startsWith('https://formsubmit.co/')
    ? Response.json({success:true}) : new Response(null,{status:url.endsWith('accepted-browser') ? 201 : 410}));
  const response = await handleRequest(request('/api/bookings',{method:'POST',data:booking()}),f.env,f.ctx);
  assert.equal(response.status,201);
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT push_status FROM bookings').get().push_status,'partial');
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM push_subscriptions').get().n,1);
  const inbox = await (await handleRequest(request('/api/admin/bookings',{owner:true}),f.env,f.ctx)).json();
  assert.match(inbox.bookings[0].notificationStatus,/Push accepted for some devices; another device failed/);
  assert.doesNotMatch(inbox.bookings[0].notificationStatus,/delivered/i);
});

test('a failed notification retains the booking and exposes failure to the owner', async t => {
  const f = fixture(t);
  const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking() }), f.env, f.ctx);
  assert.equal(response.status, 201);
  await f.drain();
  const row = f.sqlite.prepare('SELECT email_status, push_status FROM bookings').get();
  assert.equal(row.email_status, 'failed');
  assert.equal(row.push_status, 'not_enabled');
  const inbox = await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx);
  assert.equal(inbox.status, 200);
  assert.match((await inbox.json()).bookings[0].notificationStatus, /Email needs attention/);
});

test('email diagnostics expose only a fixed reason and HTTP status, never provider or customer content', async t => {
  const cases = [
    ['http-rejected', 307, () => Response.json({success:true,message:'PRIVATE_PROVIDER_BODY'}, {status:307,headers:{Location:'https://private.example/redirect-target'}})],
    ['http-rejected', 403, () => Response.json({success:false,message:'PRIVATE_PROVIDER_BODY'}, {status:403})],
    ['rate-limited', 429, () => new Response('<html>PRIVATE_PROVIDER_BODY</html>', {status:429}), 'rate_limited'],
    ['rate-limited', 429, () => Response.json({success:true,message:'PRIVATE_PROVIDER_BODY'}, {status:429}), 'rate_limited'],
    ['activation-required', 200, () => Response.json({success:false,message:'Activate PRIVATE_PROVIDER_BODY'}), 'activation_required'],
    ['activation-required', 200, () => Response.json({success:true,message:'Verify PRIVATE_PROVIDER_BODY'}), 'activation_required'],
    ['provider-rejected', 200, () => Response.json({success:false,message:'PRIVATE_PROVIDER_BODY'})],
    ['invalid-response', 200, () => new Response('PRIVATE_PROVIDER_BODY', {status:200})],
    ['network-error', null, () => {throw new Error('PRIVATE_ENDPOINT_AND_TOKEN');}],
  ];
  for (const [reason, status, response, savedStatus = 'failed'] of cases) {
    await t.test(reason, async t => {
      const f = fixture(t), logs = [];
      t.mock.method(console, 'warn', (...args) => logs.push(args));
      t.mock.method(globalThis, 'fetch', async () => response());
      const result = await handleRequest(request('/api/bookings', {method:'POST',data:booking({name:'PRIVATE_CUSTOMER_NAME',notes:'PRIVATE_CUSTOMER_NOTES'})}), f.env, f.ctx);
      assert.equal(result.status, 201);
      await f.drain();
      assert.equal(f.sqlite.prepare('SELECT email_status FROM bookings').get().email_status, savedStatus);
      assert.deepEqual(logs, [['Owner notification failed',JSON.stringify({channel:'email',reason,status})]]);
      assert.doesNotMatch(JSON.stringify(logs), /PRIVATE_|BL-|formsubmit|https/);
      const inbox = await handleRequest(request('/api/admin/bookings',{owner:true}), f.env, f.ctx);
      const label = (await inbox.json()).bookings[0].notificationStatus;
      if (savedStatus === 'rate_limited') assert.match(label,/Email rate-limited by provider \(429\) — request is saved/);
      if (savedStatus === 'activation_required') assert.match(label,/Email activation required — check your business inbox and spam folder/);
      assert.doesNotMatch(label,/PRIVATE_/);
    });
  }
});

test('push diagnostics retain sanitized provider status without exposing subscription credentials', async t => {
  const f = fixture(t), logs = [];
  await ownerSession(f);
  const vapid = await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  f.env.VAPID_PUBLIC_KEY = Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url');
  f.env.VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey('jwk',vapid.privateKey)).d;
  const receiver = createECDH('prime256v1'); receiver.generateKeys();
  const subscription = {endpoint:'https://fcm.googleapis.com/fcm/send/PRIVATE_TEST_CREDENTIAL',expirationTime:null,
    keys:{p256dh:receiver.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
  f.sqlite.prepare('INSERT INTO push_subscriptions (id, owner_id, subscription, created_at) VALUES (?, ?, ?, ?)')
    .run('PRIVATE_SUBSCRIPTION_ID','owner-stable-id',JSON.stringify(subscription),new Date().toISOString());
  t.mock.method(console, 'warn', (...args) => logs.push(args));
  t.mock.method(globalThis, 'fetch', async () => new Response('PRIVATE_PROVIDER_BODY', {status:401}));
  const result = await sendPushToOwner(f.env,'booking','BL-PRIVATE-BOOKING');
  assert.equal(result.failed,1);
  assert.equal(result.accepted,0);
  assert.deepEqual(logs,[['Owner notification failed',JSON.stringify({channel:'push',reason:'push-service-rejected',status:401})]]);
  assert.doesNotMatch(JSON.stringify(logs),/PRIVATE_|BL-|https|fcm/);
  assert.equal(JSON.stringify(logs).includes(f.env.VAPID_PRIVATE_KEY),false);
});

test('dealer inquiry scope reaches the saved request and owner notification without a forced single vehicle', async t => {
  const f = fixture(t);
  let notified;
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    notified = JSON.parse(options.body);
    return Response.json({success:true});
  });
  const data = booking({service:'Dealer / fleet care',vehicle:'',business_name:'Example Motors',
    vehicle_volume:'20–30 vehicles each month',services_needed:'Interior refresh and exterior wash',schedule:'Monday mornings',notes:'Call the manager.'});
  const response = await handleRequest(request('/api/bookings', {method:'POST',data}), f.env, f.ctx);
  assert.equal(response.status, 201);
  await f.drain();
  const saved = f.sqlite.prepare('SELECT * FROM bookings').get();
  assert.equal(saved.vehicle, 'Business fleet');
  assert.equal(saved.vehicle_size, 'Fleet vehicles');
  assert.match(saved.notes, /Business: Example Motors/);
  assert.match(saved.notes, /Vehicle volume: 20–30 vehicles each month/);
  assert.match(saved.notes, /Services needed: Interior refresh and exterior wash/);
  assert.match(saved.notes, /Preferred schedule: Monday mornings/);
  assert.match(saved.notes, /Customer notes: Call the manager\./);
  assert.equal(notified.notes, saved.notes);
  assert.equal(notified.menu_estimate, 'Business care inquiry');
  assert.throws(() => validateBooking({...data,business_name:'x'.repeat(161)}), error => error.status === 400);
  assert.throws(() => validateBooking({...data,services_needed:{unexpected:true}}), error => error.status === 400);
});

test('conversion counts record accepted requests once, never rejected submissions or safe retries', async t => {
  const f = fixture(t);
  const data = booking();
  assert.equal((await handleRequest(request('/api/bookings', {method:'POST',data}), f.env, f.ctx)).status, 201);
  await f.drain();
  assert.equal((await handleRequest(request('/api/bookings', {method:'POST',data}), f.env, f.ctx)).status, 200);
  assert.equal((await handleRequest(request('/api/bookings', {method:'POST',data:{...data,service:'Diamond'}}), f.env, f.ctx)).status, 409);
  assert.equal((await handleRequest(request('/api/bookings', {method:'POST',data:{...data,request_reference:'BL-BAD-COUPON0001',coupon:'BUBBLE15'}}), f.env, f.ctx)).status, 400);
  await f.drain();
  const rows = f.sqlite.prepare('SELECT event, page, count FROM conversion_counts').all();
  assert.equal(rows.length, 1);
  assert.deepEqual({...rows[0]}, {event:'request_success',page:'/',count:1});
});

test('anonymous call and directions measurement stores only aggregate fields and cannot fake a saved request', async t => {
  const f = fixture(t);
  for (const event of ['call_click','directions_click']) {
    const response = await handleRequest(request('/api/events', {method:'POST',data:{event,page:'/inside-out-car-wash/',name:'Never store this',phone:'Never store this'}}), f.env, f.ctx);
    assert.equal(response.status, 202);
  }
  assert.equal((await handleRequest(request('/api/events', {method:'POST',data:{event:'call_click',page:'/?email=private@example.com'}}), f.env, f.ctx)).status, 202);
  assert.equal((await handleRequest(request('/api/events', {method:'POST',data:{event:'request_success',page:'/'}}), f.env, f.ctx)).status, 400);
  assert.equal((await handleRequest(request('/api/events', {method:'POST',origin:'https://evil.example',data:{event:'call_click',page:'/'}}), f.env, f.ctx)).status, 403);
  const rows = f.sqlite.prepare('SELECT * FROM conversion_counts ORDER BY event, page').all();
  assert.equal(rows.length, 3);
  assert.deepEqual(Object.keys(rows[0]).sort(), ['count','day','event','page']);
  assert.equal(JSON.stringify(rows).includes('private@example.com'), false);
  assert.equal(rows.some(row => row.event === 'request_success'), false);
});

test('real JPEG uploads work, hidden uploads stay private, last visible photo remains protected', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const image = readFileSync(new URL('../site/assets/front-after.jpg', import.meta.url));
  const info = imageInfo(image);
  assert.equal(info.type, 'image/jpeg');
  assert.ok(info.width > 0 && info.height > 0);
  const form = new FormData();
  form.set('image', new Blob([image], { type: 'image/jpeg' }), 'customer-photo.jpg');
  form.set('caption', 'Our detailed interior');
  form.set('alt', 'A clean vehicle interior');
  const upload = await handleRequest(request('/api/admin/photos', { method: 'POST', owner: true, csrf, body: form }), f.env, f.ctx);
  assert.equal(upload.status, 201);
  const { photo } = await upload.json();
  assert.equal(photo.width, info.width);
  assert.equal(f.objects.size, 1);
  const change = (id, method, data) => handleRequest(request('/api/admin/photos/' + id, { method, data, owner: true, csrf }), f.env, f.ctx);
  assert.equal((await change(photo.id, 'PATCH', { published: false })).status, 200);
  const publicList = await (await handleRequest(request('/api/hero-photos'), f.env, f.ctx)).json();
  assert.equal(publicList.photos.some(item => item.id === photo.id), false);
  assert.equal((await handleRequest(request('/media/' + photo.id), f.env, f.ctx)).status, 404);
  assert.equal((await handleRequest(request('/media/' + photo.id, { owner: true }), f.env, f.ctx)).status, 200);
  assert.equal((await change('original-front-after', 'PATCH', { published: false })).status, 200);
  assert.equal((await change('original-rear-after', 'PATCH', { published: false })).status, 400);
  assert.equal((await change('original-rear-after', 'DELETE')).status, 400);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE published = 1').get().n, 1);
});

test('SVG disguised as an image is rejected without storing a new object', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
  assert.throws(() => imageInfo(svg));
  const form = new FormData();
  form.set('image', new Blob([svg], { type: 'image/jpeg' }), 'fake.jpg');
  form.set('caption', 'Fake image');
  const response = await handleRequest(request('/api/admin/photos', { method: 'POST', owner: true, csrf, body: form }), f.env, f.ctx);
  assert.equal(response.status, 400);
  assert.equal(f.objects.size, 0);
});

test('rejects a 24-byte PNG prefix that declares dimensions but has no complete image data', () => {
  const prefix = Buffer.alloc(24);
  prefix.set([137, 80, 78, 71, 13, 10, 26, 10]);
  prefix.write('IHDR', 12);
  prefix.writeUInt32BE(100, 16);
  prefix.writeUInt32BE(100, 20);
  assert.throws(() => imageInfo(prefix), error => error.status === 400);
});

const queueImage = readFileSync(new URL('../site/assets/front-after.jpg', import.meta.url));
const secondQueueImage = readFileSync(new URL('../site/assets/rear-after.jpg', import.meta.url));

function uploadQueuePhoto(f, csrf, uploadId, image = queueImage) {
  const form = new FormData();
  form.set('image', new Blob([image], { type: 'image/jpeg' }), 'queue-photo.jpg');
  form.set('caption', 'A detailed customer car');
  form.set('alt', 'A freshly detailed vehicle interior');
  form.set('upload_id', uploadId);
  return handleRequest(request('/api/admin/photos', {
    method: 'POST', owner: true, csrf, body: form,
  }), f.env, f.ctx);
}

test('upload ID sequential retries reuse one photo row and one R2 object', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const id = '11111111-1111-4111-8111-111111111111';
  const first = await uploadQueuePhoto(f, csrf, id);
  assert.equal(first.status, 201);
  assert.equal((await first.json()).photo.id, id);
  const retry = await uploadQueuePhoto(f, csrf, id);
  assert.equal(retry.status, 200);
  const result = await retry.json();
  assert.equal(result.reused, true);
  assert.equal(result.photo.id, id);
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE object_key IS NOT NULL').get().n, 1);
  assert.equal(f.objects.size, 1);
  assert.deepEqual(Buffer.from([...f.objects.values()][0]), queueImage);
});

test('upload ID concurrent retries converge on one photo row and one R2 object', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const id = '22222222-2222-4222-8222-222222222222';
  const originalPut = f.env.BUCKET.put;
  let puts = 0;
  let release;
  const bothWritten = new Promise(resolve => { release = resolve; });
  f.env.BUCKET.put = async (...args) => {
    const result = await originalPut(...args);
    if (++puts === 2) release();
    // Both requests observe no existing row and write before either can insert.
    await bothWritten;
    return result;
  };
  const responses = await Promise.all([
    uploadQueuePhoto(f, csrf, id),
    uploadQueuePhoto(f, csrf, id),
  ]);
  assert.deepEqual(responses.map(response => response.status).sort(), [200, 201]);
  const results = await Promise.all(responses.map(response => response.json()));
  assert.equal(results.filter(result => result.reused).length, 1);
  assert.ok(results.every(result => result.photo.id === id));
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE object_key IS NOT NULL').get().n, 1);
  assert.equal(f.objects.size, 1);
  assert.deepEqual(Buffer.from([...f.objects.values()][0]), queueImage);
});

test('upload ID cannot replace an existing photo with different valid image bytes', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const id = '33333333-3333-4333-8333-333333333333';
  assert.equal(imageInfo(secondQueueImage).type, 'image/jpeg');
  assert.notDeepEqual(queueImage, secondQueueImage);
  assert.equal((await uploadQueuePhoto(f, csrf, id)).status, 201);
  const before = { ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(id) };
  const replacement = await uploadQueuePhoto(f, csrf, id, secondQueueImage);
  assert.equal(replacement.status, 409);
  assert.deepEqual({ ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(id) }, before);
  assert.equal(f.objects.size, 1);
  assert.deepEqual(Buffer.from(f.objects.get(before.object_key)), queueImage);
});

test('distinct upload queue IDs save both selected photos', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const ids = ['44444444-4444-4444-8444-444444444444', '55555555-5555-4555-8555-555555555555'];
  const responses = await Promise.all([
    uploadQueuePhoto(f, csrf, ids[0], queueImage),
    uploadQueuePhoto(f, csrf, ids[1], secondQueueImage),
  ]);
  assert.deepEqual(responses.map(response => response.status), [201, 201]);
  const results = await Promise.all(responses.map(response => response.json()));
  assert.deepEqual(results.map(result => result.photo.id).sort(), [...ids].sort());
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos WHERE object_key IS NOT NULL').get().n, 2);
  assert.equal(f.objects.size, 2);
  for (const [index, id] of ids.entries()) {
    const row = f.sqlite.prepare('SELECT object_key FROM photos WHERE id = ?').get(id);
    assert.deepEqual(Buffer.from(f.objects.get(row.object_key)), index === 0 ? queueImage : secondQueueImage);
  }
});

function captionPhotoForm(caption, alt) {
  const form = new FormData();
  form.set('image', new Blob([queueImage], { type: 'image/jpeg' }), 'caption-regression.jpg');
  form.set('caption', caption);
  if (alt !== undefined) form.set('alt', alt);
  return form;
}

async function publicCaptionPhoto(f, id) {
  const response = await handleRequest(request('/api/hero-photos'), f.env, f.ctx);
  assert.equal(response.status, 200);
  return (await response.json()).photos.find(photo => photo.id === id);
}

test('long multiline photo captions and descriptions survive upload, edit and public catalog reads', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const caption = ('Customer truck — Diamond detail\nFull caption with owner-entered line breaks. ').repeat(20).slice(0, 999) + '.';
  const alt = ('Exterior and interior service\nAll details should stay visible beneath this photo. ').repeat(20).slice(0, 999) + '.';
  assert.equal(caption.length, 1000);
  assert.equal(alt.length, 1000);
  const upload = await handleRequest(request('/api/admin/photos', {
    method: 'POST', owner: true, csrf, body: captionPhotoForm(caption, alt),
  }), f.env, f.ctx);
  assert.equal(upload.status, 201);
  const { photo } = await upload.json();
  assert.equal(photo.caption, caption);
  assert.equal(photo.alt, alt);
  const published = await publicCaptionPhoto(f, photo.id);
  assert.equal(published.caption, caption);
  assert.equal(published.alt, alt);

  const edited = {
    caption: ('Updated customer caption\nStill complete after saving from the photo editor. ').repeat(16).slice(0, 989) + '.',
    alt: ('Updated service description\nIncludes the final sentence beyond the old short limit. ').repeat(14).slice(0, 979) + '.',
  };
  const update = await handleRequest(request('/api/admin/photos/' + photo.id, {
    method: 'PATCH', owner: true, csrf,
    data: { caption: edited.caption.replaceAll('\n', '\r\n'), alt: edited.alt.replaceAll('\n', '\r\n') },
  }), f.env, f.ctx);
  assert.equal(update.status, 200);
  const editedPublic = await publicCaptionPhoto(f, photo.id);
  assert.equal(editedPublic.caption, edited.caption);
  assert.equal(editedPublic.alt, edited.alt);
  assert.equal(f.objects.size, 1, 'Editing text must not replace or duplicate the photo.');
  assert.deepEqual(Buffer.from([...f.objects.values()][0]), queueImage);
});

test('long manual photo captions upload when the optional description is blank or omitted', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const caption = ('Full customer caption\nA long caption should not fail because its description is empty. ').repeat(8).trim();
  assert.ok(caption.length > 180 && caption.length <= 1000);
  for (const alt of ['', undefined]) {
    const upload = await handleRequest(request('/api/admin/photos', {
      method: 'POST', owner: true, csrf, body: captionPhotoForm(caption, alt),
    }), f.env, f.ctx);
    assert.equal(upload.status, 201);
    const { photo } = await upload.json();
    assert.equal(photo.caption, caption);
    assert.equal(photo.alt, caption);
    const published = await publicCaptionPhoto(f, photo.id);
    assert.equal(published.caption, caption);
    assert.equal(published.alt, caption);
    const editedCaption = 'Updated\n' + caption;
    const update = await handleRequest(request('/api/admin/photos/' + photo.id, {
      method: 'PATCH', owner: true, csrf, data: { caption: editedCaption, alt: '' },
    }), f.env, f.ctx);
    assert.equal(update.status, 200);
    const editedPublic = await publicCaptionPhoto(f, photo.id);
    assert.equal(editedPublic.caption, editedCaption);
    assert.equal(editedPublic.alt, editedCaption);
  }
});

test('overlong photo captions and descriptions are rejected without creating or changing photos', async t => {
  const f = fixture(t);
  const csrf = await ownerSession(f);
  const existing = await uploadQueuePhoto(f, csrf, '66666666-6666-4666-8666-666666666666');
  assert.equal(existing.status, 201);
  const { photo } = await existing.json();
  const before = { ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(photo.id) };
  const originalCount = f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get().n;
  const tooLong = 'x'.repeat(1001);
  for (const data of [{ caption: tooLong, alt: 'Short description' }, { caption: 'Short caption', alt: tooLong }]) {
    const upload = await handleRequest(request('/api/admin/photos', {
      method: 'POST', owner: true, csrf, body: captionPhotoForm(data.caption, data.alt),
    }), f.env, f.ctx);
    assert.equal(upload.status, 400);
    const update = await handleRequest(request('/api/admin/photos/' + photo.id, {
      method: 'PATCH', owner: true, csrf, data,
    }), f.env, f.ctx);
    assert.equal(update.status, 400);
    assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM photos').get().n, originalCount);
    assert.deepEqual({ ...f.sqlite.prepare('SELECT * FROM photos WHERE id = ?').get(photo.id) }, before);
    assert.equal(f.objects.size, 1);
    assert.deepEqual(Buffer.from(f.objects.get(before.object_key)), queueImage);
  }
});

test('customer date validation uses the same one-year limit as the server', () => {
  // Friday to Saturday and Sunday, so the closed Monday does not mask the one-year limit.
  assert.equal(bookingClient.exports.validatePreferredDate('2027-11-27', '2026-11-27'), '');
  assert.match(bookingClient.exports.validatePreferredDate('2027-11-28', '2026-11-27'), /within the next year/);
});

test('engine notice is retained independently of customer notes and survives a duplicate submission',async t=>{
  const f=fixture(t); f.env.BOOKING_EMAIL_MODE='gmail_reconciliation';
  const data=booking({service:'Hand Wash',engine_addon:true,engine_notice:engineNotice.version,notes:'Please inspect first'});
  const submit=()=>handleRequest(request('/api/bookings',{method:'POST',data}),f.env,f.ctx);
  assert.equal((await submit()).status,201);
  assert.equal((await submit()).status,200);
  const [saved]=f.sqlite.prepare('SELECT engine_acknowledgment, created_at, menu_estimate FROM bookings').all();
  assert.deepEqual(JSON.parse(saved.engine_acknowledgment),engineNotice);
  assert.ok(Number.isFinite(Date.parse(saved.created_at)));
  assert.match(saved.menu_estimate,/From \$69\.98/);
  assert.equal(f.sqlite.prepare('SELECT count(*) AS n FROM bookings').get().n,1);
  await f.drain();
});
test('hourly Gmail mode persists one queue entry at save time and records an owner-verified receipt separately', async t => {
  const f = fixture(t);
  f.env.BOOKING_EMAIL_MODE = 'gmail_reconciliation';
  let outbound = 0;
  t.mock.method(globalThis, 'fetch', async () => { outbound++; throw new Error('Unexpected relay'); });
  const submit = () => handleRequest(request('/api/bookings', {method:'POST', data:booking()}), f.env, f.ctx);
  assert.equal((await submit()).status, 201);
  const status = () => f.sqlite.prepare('SELECT email_status AS state FROM bookings').get().state;
  assert.equal(status(), 'queued_gmail');
  assert.equal((await submit()).status, 200);
  await f.drain();
  assert.equal(outbound, 0);
  const receipt = '/api/admin/bookings/' + booking().request_reference + '/email-receipt';
  assert.notEqual((await handleRequest(request(receipt, {method:'POST',data:{}}), f.env, f.ctx)).status, 200);
  assert.equal(status(), 'queued_gmail');
  const csrf = await ownerSession(f);
  assert.equal((await handleRequest(request(receipt, {method:'POST', owner:true, csrf, data:{}}), f.env, f.ctx)).status, 200);
  assert.equal(status(), 'owner_confirmed');
  assert.equal(f.sqlite.prepare('SELECT status FROM bookings').get().status, 'new');
});

const HOUR = 3600000, CUTOFF = Date.parse(OLD_REQUESTS_CUTOFF);
const requestRow = f => (id, at) => f.sqlite.prepare("INSERT INTO bookings (id,fingerprint,created_at,status,name,phone,email,service,vehicle,vehicle_size,preferred_date,preferred_time,menu_estimate,notes,email_status,push_status) " +
  "VALUES (?,?,?,'new','Test Customer','3125550100','','Gold','Car','Sedan','','flexible (Chicago time)','$49.99','','queued_gmail','pending')").run(id, id, at);
const inbox = async (f, options = { owner: true }, path = '/api/admin/bookings', env = f.env) => {
  const response = await handleRequest(request(path, options), env, f.ctx);
  return { status: response.status, ids: response.status === 200 ? (await response.json()).bookings.map(item => item.id).sort() : null };
};
const cleanupMarker = f => { const row = f.sqlite.prepare('SELECT value FROM settings WHERE key = ?').get(OLD_REQUESTS_MARKER); return row ? JSON.parse(row.value) : null; };

test('the request cleanup cutoff had already passed when this release was built', () => {
  assert.match(OLD_REQUESTS_CUTOFF, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/, 'same format as created_at');
  assert.ok(CUTOFF <= Date.now(), 'OLD_REQUESTS_CUTOFF must be a time before the release is built, never a future time');
});

test('the one-time cleanup runs on the owner\'s first dashboard load: older requests go, newer ones stay, and it never runs again', async t => {
  const f = fixture(t, { requestsCleared: false });
  const logs = t.mock.method(console, 'log', () => {});
  const errors = t.mock.method(console, 'error', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: CUTOFF + 3 * HOUR });
  const insert = requestRow(f);
  insert('BL-OLD-CLEAN-0001', '2026-11-20T15:00:00.000Z');
  insert('BL-OLD-CLEAN-0002', new Date(CUTOFF - 1).toISOString());
  insert('BL-KEEP-CLEAN-0003', OLD_REQUESTS_CUTOFF);
  insert('BL-KEEP-CLEAN-0004', new Date(CUTOFF + 1).toISOString());
  const all = ['BL-KEEP-CLEAN-0003', 'BL-KEEP-CLEAN-0004', 'BL-OLD-CLEAN-0001', 'BL-OLD-CLEAN-0002'];
  const ownerToken = await ownerSession(f);
  // A manager's dashboard, a cross-site request and a rejected page request never run it.
  const granted = await handleRequest(request('/api/admin/staff', { method: 'PUT', owner: true, csrf: ownerToken, data: { email: 'mgr@example.com', role: 'manager' } }), f.env, f.ctx);
  assert.equal(granted.status, 200);
  const manager = { owner: true, email: 'mgr@example.com', id: 'manager-test-id' };
  assert.equal((await handleRequest(request('/api/admin/session', manager), f.env, f.ctx)).status, 200);
  assert.deepEqual(await inbox(f, manager), { status: 200, ids: all });
  assert.deepEqual(await inbox(f, { owner: true, headers: { 'Sec-Fetch-Site': 'cross-site' } }), { status: 200, ids: all });
  assert.deepEqual(await inbox(f, { owner: true, headers: { 'Sec-Fetch-Site': 'same-site' } }), { status: 200, ids: all });
  assert.equal((await inbox(f, { owner: true }, '/api/admin/bookings?before=nope&id=x')).status, 400);
  assert.equal(cleanupMarker(f), null);
  // If the database refuses the transaction, the dashboard still loads, nothing is removed and the next load tries again.
  const batch = f.env.DB.batch;
  f.env.DB.batch = async () => { throw new Error('database busy'); };
  assert.deepEqual(await inbox(f), { status: 200, ids: all });
  assert.equal(errors.mock.callCount(), 1);
  assert.equal(cleanupMarker(f), null);
  f.env.DB.batch = batch;
  assert.deepEqual(await inbox(f, { owner: true, headers: { 'Sec-Fetch-Site': 'same-origin' } }), { status: 200, ids: ['BL-KEEP-CLEAN-0003', 'BL-KEEP-CLEAN-0004'] });
  const marker = cleanupMarker(f);
  assert.deepEqual([marker.cutoff, marker.before, marker.removed], [OLD_REQUESTS_CUTOFF, OLD_REQUESTS_CUTOFF, 2]);
  assert.equal(errors.mock.callCount(), 1, 'no error after the successful run');
  assert.equal(logs.mock.callCount(), 1);
  // Once done it never runs again, in this instance or in a fresh one that only sees the marker.
  insert('BL-OLD-CLEAN-0005', '2026-11-21T15:00:00.000Z');
  const remaining = ['BL-KEEP-CLEAN-0003', 'BL-KEEP-CLEAN-0004', 'BL-OLD-CLEAN-0005'];
  assert.deepEqual((await inbox(f)).ids, remaining);
  assert.deepEqual((await inbox(f, { owner: true }, '/api/admin/bookings', { ...f.env, DB: { ...f.env.DB } })).ids, remaining);
  assert.equal(errors.mock.callCount(), 1);
  // A request made through the form after the release is kept.
  assert.equal((await handleRequest(request('/api/bookings', { method: 'POST', data: booking() }), f.env, f.ctx)).status, 201);
  await f.drain();
  assert.equal((await inbox(f)).ids.length, 4);
});

test('requests from the two hours before the first load are kept, and two first loads at once remove the rows only once', async t => {
  const f = fixture(t, { requestsCleared: false });
  const logs = t.mock.method(console, 'log', () => {});
  t.mock.method(console, 'error', () => {});
  const firstLoad = CUTOFF + 30 * 60000;
  t.mock.timers.enable({ apis: ['Date'], now: firstLoad });
  const insert = requestRow(f);
  insert('BL-OLD-CLEAN-0101', new Date(CUTOFF - 3 * HOUR).toISOString());
  insert('BL-RECENT-CLEAN-0102', new Date(CUTOFF - HOUR).toISOString());
  insert('BL-OLD-CLEAN-0103', '2026-10-01T12:00:00.000Z');
  await ownerSession(f);
  // Two instances that both miss the marker check run the transaction; only the one that stored the marker deletes.
  const blind = () => ({ ...f.env, DB: { ...f.env.DB, prepare: sql => /SELECT 1 AS done FROM settings/.test(sql) ? { bind: () => ({ first: async () => null }) } : f.env.DB.prepare(sql) } });
  const results = await Promise.all([blind(), blind()].map(env => inbox(f, { owner: true }, '/api/admin/bookings', env)));
  assert.deepEqual(results.map(result => result.status), [200, 200]);
  assert.deepEqual(f.sqlite.prepare('SELECT id FROM bookings ORDER BY id').all().map(row => row.id), ['BL-RECENT-CLEAN-0102']);
  const marker = cleanupMarker(f);
  assert.equal(marker.before, new Date(firstLoad - 2 * HOUR).toISOString());
  assert.equal(marker.removed, 2);
  assert.equal(logs.mock.callCount(), 1, 'only one run removed anything');
  // An hour later another instance that misses the marker check still removes nothing: only the run
  // that stored the marker may delete, so the request kept for its pending alert stays.
  t.mock.timers.setTime(firstLoad + HOUR);
  assert.equal((await inbox(f, { owner: true }, '/api/admin/bookings', blind())).status, 200);
  assert.deepEqual(f.sqlite.prepare('SELECT id FROM bookings ORDER BY id').all().map(row => row.id), ['BL-RECENT-CLEAN-0102']);
  assert.equal(cleanupMarker(f).removed, 2);
});

test('the cleanup never runs more than three days after the cutoff, so a restored backup is not cleared again', async t => {
  const f = fixture(t, { requestsCleared: false });
  t.mock.method(console, 'log', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: CUTOFF + 4 * 24 * HOUR });
  requestRow(f)('BL-OLD-CLEAN-0201', '2026-11-20T15:00:00.000Z');
  await ownerSession(f);
  assert.deepEqual(await inbox(f), { status: 200, ids: ['BL-OLD-CLEAN-0201'] });
  assert.equal(cleanupMarker(f), null);
});

test('a release that changes the menu saves it once, so a dashboard tab or request form opened earlier must reload', async t => {
  const f = fixture(t);
  const older = JSON.parse(readFileSync(new URL('../server/business-defaults.json', import.meta.url), 'utf8'));
  older.menuVersion = 7; older.services['Window Tint'].price = 29900; older.services['Ceramic Window Tint'].price = 49900;
  f.sqlite.prepare('INSERT INTO business_revisions (revision, config, changed_by, changed_at) VALUES (1, ?, ?, ?)')
    .run(JSON.stringify(older), 'owner-stable-id test@example.com', '2026-12-01T00:00:00.000Z');
  const csrf = await ownerSession(f);
  const call = (path, options = {}) => handleRequest(request(path, options), f.env, f.ctx);
  const tint = await (await call('/window-tint/')).text();
  assert.equal(JSON.parse(tint.match(/id="business-catalog">([\s\S]*?)<\/script>/)[1]).revision, 2, 'the first page after the release already carries the new revision');
  assert.ok(tint.includes('$349.00'), 'standard tint at the new price');
  assert.ok(tint.includes('Starting at $549'), 'ceramic tint at the new price');
  assert.ok(!tint.includes('$299'), 'no old standard tint price');
  assert.ok(tint.includes('Ceramic Window Tint · Starting at $549') && !tint.includes('Ceramic Window Tint · Starting at $499'), 'request form lists ceramic at the new price');
  const saved = await (await call('/api/admin/business', { owner: true })).json();
  assert.deepEqual([saved.revision, saved.history[0].changedBy, saved.config.menuVersion], [2, MENU_UPDATE_NOTE, 8]);
  assert.deepEqual([saved.config.services['Window Tint'].price, saved.config.services['Ceramic Window Tint'].price], [34900, 54900]);
  await call('/');
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM business_revisions').get().n, 2, 'later reads add nothing');
  // A dashboard tab opened before the release holds revision 1 and the old prices: its save is refused.
  const stale = await call('/api/admin/business', { method: 'PUT', owner: true, csrf, data: { config: { ...older, holidays: ['2026-12-25'] }, revision: 1 } });
  assert.equal(stale.status, 409);
  // A request form opened before the release is asked to reload; a new one goes through at the new price.
  assert.equal((await call('/api/bookings', { method: 'POST', data: booking({ service: 'Window Tint', catalog_revision: 1, request_reference: 'BL-TINT-OLDFORM1' }) })).status, 409);
  assert.equal((await call('/api/bookings', { method: 'POST', data: booking({ service: 'Window Tint', catalog_revision: 2, request_reference: 'BL-TINT-NEWFORM2' }) })).status, 201);
  await f.drain();
  assert.equal(f.sqlite.prepare("SELECT menu_estimate FROM bookings WHERE id = 'BL-TINT-NEWFORM2'").get().menu_estimate, 'From $349.00');
  // A tab opened after the release saves normally.
  assert.equal((await call('/api/admin/business', { method: 'PUT', owner: true, csrf, data: { config: saved.config, revision: 2 } })).status, 200);
});

test('a dashboard page loaded before the release cannot save the old menu, even as the first request after it', async t => {
  const f = fixture(t);
  const older = JSON.parse(readFileSync(new URL('../server/business-defaults.json', import.meta.url), 'utf8'));
  older.menuVersion = 7; older.services['Window Tint'].price = 29900; older.services['Ceramic Window Tint'].price = 49900;
  f.sqlite.prepare('INSERT INTO business_revisions (revision, config, changed_by, changed_at) VALUES (1, ?, ?, ?)')
    .run(JSON.stringify(older), 'owner-stable-id test@example.com', '2026-12-01T00:00:00.000Z');
  const csrf = csrfToken('owner-stable-id', f.env);
  // The owner row is bound by the session check, which does not read the menu.
  f.sqlite.prepare("INSERT OR IGNORE INTO owner (id, user_id, created_at) VALUES (1, 'owner-stable-id', '2026-12-01T00:00:00.000Z')").run();
  const call = (path, options = {}) => handleRequest(request(path, options), f.env, f.ctx);
  const stale = await call('/api/admin/business', { method: 'PUT', owner: true, csrf: await csrf, data: { config: older, revision: 1 } });
  assert.equal(stale.status, 409);
  assert.match((await stale.json()).error || '', /Reload/);
  const withoutVersion = { ...older }; delete withoutVersion.menuVersion;
  assert.equal((await call('/api/admin/business', { method: 'PUT', owner: true, csrf: await csrf, data: { config: withoutVersion, revision: 1 } })).status, 409);
  const current = await (await call('/api/admin/business', { owner: true })).json();
  assert.deepEqual([current.revision, current.config.services['Window Tint'].price], [2, 34900]);
});

test('after a rollback and a roll-forward, a price the owner saved in between is kept and no revision is added', async t => {
  const f = fixture(t);
  const older = JSON.parse(readFileSync(new URL('../server/business-defaults.json', import.meta.url), 'utf8'));
  older.menuVersion = 7; older.services['Window Tint'].price = 29900; older.services['Ceramic Window Tint'].price = 49900;
  const save = f.sqlite.prepare('INSERT INTO business_revisions (revision, config, changed_by, changed_at) VALUES (?, ?, ?, ?)');
  save.run(1, JSON.stringify(older), 'owner-stable-id test@example.com', '2026-12-01T00:00:00.000Z');
  const call = (path, options = {}) => handleRequest(request(path, options), f.env, f.ctx);
  assert.ok((await (await call('/window-tint/')).text()).includes('$349.00'));
  // Saved by the previous release after a rollback: menu version 7, the owner chose $299 again.
  save.run(3, JSON.stringify(older), 'owner-stable-id test@example.com', '2026-12-10T00:00:00.000Z');
  const page = await (await call('/window-tint/')).text();
  assert.ok(page.includes('$299.00') && !page.includes('$349.00'), 'the owner\'s saved price is served');
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM business_revisions').get().n, 3, 'no new revision');
});

test('the owner can page past 200 requests created at the same time without losing a reference', async t => {
  const f = fixture(t);
  const insert = f.sqlite.prepare("INSERT INTO bookings (id,fingerprint,created_at,status,name,phone,email,service,vehicle,vehicle_size,preferred_date,preferred_time,menu_estimate,notes,email_status,push_status) VALUES (?,?,'2026-11-28T20:00:00.000Z','new','','','','','','','','','','','pending','pending')");
  for (let i=0; i<203; i++) { const id = 'BL-PAGE-' + String(i).padStart(8,'0'); insert.run(id,id); }
  await ownerSession(f);
  const page = async suffix => (await handleRequest(request('/api/admin/bookings' + suffix, {owner:true}), f.env, f.ctx)).json();
  const first = await page('');
  const second = await page('?' + new URLSearchParams(first.nextCursor));
  assert.equal(first.bookings.length,200);
  assert.equal(second.bookings.length,3);
  assert.equal(second.nextCursor,null);
  assert.equal(new Set([...first.bookings,...second.bookings].map(b=>b.id)).size,203);
});

// Where a request came from: utm_source, utm_medium, utm_campaign, utm_content and the referrer host.
const SOURCE_COLUMNS = 'utm_source, utm_medium, utm_campaign, utm_content, referrer_host';
const sourceRow = f => ({ ...f.sqlite.prepare('SELECT ' + SOURCE_COLUMNS + ' FROM bookings').get() });

test('a request is saved with the link that brought the visitor, and the owner inbox shows it', async t => {
  const f = fixture(t);
  const source = { utm_source: 'instagram', utm_medium: 'social', utm_campaign: 'bubble-launch', utm_content: 'ig-bio', referrer_host: 'l.instagram.com' };
  const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking(source) }), f.env, f.ctx);
  assert.equal(response.status, 201);
  await f.drain();
  assert.deepEqual(sourceRow(f), source);
  await ownerSession(f);
  const saved = (await (await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx)).json()).bookings[0];
  assert.deepEqual([saved.utmSource, saved.utmMedium, saved.utmCampaign, saved.utmContent, saved.referrerHost],
    ['instagram', 'social', 'bubble-launch', 'ig-bio', 'l.instagram.com']);
});

test('a malformed or personal-looking source is dropped and never blocks the request', async t => {
  const f = fixture(t);
  const dirty = booking({ utm_source: ' Instagram ', utm_medium: 'sam@example.com', utm_campaign: 'x'.repeat(65), utm_content: { nested: 1 }, referrer_host: 'evil.example/path?x=1' });
  assert.equal((await handleRequest(request('/api/bookings', { method: 'POST', data: dirty }), f.env, f.ctx)).status, 201);
  await f.drain();
  assert.deepEqual(sourceRow(f), { utm_source: 'instagram', utm_medium: null, utm_campaign: null, utm_content: null, referrer_host: null });
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
});

test('requests saved before source tracking, and direct visits, still appear in the owner inbox', async t => {
  const f = fixture(t);
  // The pre-change INSERT never mentions the new columns, as for every request saved before migration 0007.
  f.sqlite.prepare("INSERT INTO bookings (id,fingerprint,created_at,status,name,phone,email,service,vehicle,vehicle_size,preferred_date,preferred_time,menu_estimate,notes,email_status,push_status) " +
    "VALUES ('BL-OLD-00000001','old','2026-12-01T00:00:00.000Z','new','Old Customer','3125550199','','Gold','Car','Sedan','','flexible (Chicago time)','$49.99','','pending','pending')").run();
  assert.equal((await handleRequest(request('/api/bookings', { method: 'POST', data: booking() }), f.env, f.ctx)).status, 201);
  await f.drain();
  await ownerSession(f);
  const inbox = await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx);
  assert.equal(inbox.status, 200);
  const { bookings } = await inbox.json();
  assert.equal(bookings.length, 2);
  for (const item of bookings) for (const key of ['utmSource', 'utmMedium', 'utmCampaign', 'utmContent', 'referrerHost']) assert.equal(item[key], null, item.id + ' ' + key);
  assert.ok(bookings.some(item => item.id === 'BL-OLD-00000001' && item.name === 'Old Customer'));
});

test('a safe retry never duplicates the request or rewrites its saved source', async t => {
  const f = fixture(t);
  const submit = data => handleRequest(request('/api/bookings', { method: 'POST', data }), f.env, f.ctx);
  const first = booking({ utm_source: 'instagram', utm_content: 'ig-bio' });
  assert.equal((await submit(first)).status, 201);
  assert.equal((await submit(first)).status, 200);
  // The same reference and answers sent again with no source, or another one, is still the same request.
  assert.equal((await submit(booking())).status, 200);
  assert.equal((await submit(booking({ utm_source: 'tiktok', utm_content: 'tt-bio' }))).status, 200);
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
  assert.deepEqual(sourceRow(f), { utm_source: 'instagram', utm_medium: null, utm_campaign: null, utm_content: 'ig-bio', referrer_host: null });
});

test('the source is checked on its own and never changes what the booking is or what the owner is told', () => {
  assert.deepEqual({ ...validateSource({}) }, { referrerHost: null, utmSource: null, utmMedium: null, utmCampaign: null, utmContent: null });
  assert.deepEqual({ ...validateSource({ utm_source: ' TikTok ', utm_content: 'tt-bio', referrer_host: 'WWW.tiktok.com' }) },
    { referrerHost: 'www.tiktok.com', utmSource: 'tiktok', utmMedium: null, utmCampaign: null, utmContent: 'tt-bio' });
  assert.equal(validateSource({ utm_source: ['instagram'], utm_content: 'a b' }).utmSource, null);
  assert.equal(validateSource({ utm_content: 'a b' }).utmContent, null);
  assert.deepEqual(validateBooking(booking({ utm_source: 'instagram', utm_content: 'ig-bio', referrer_host: 'l.instagram.com' })), validateBooking(booking()));
});

test('a request is still saved, without its source, if this version runs before migration 0007', async t => {
  const f = fixture(t);
  for (const column of ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'referrer_host']) f.sqlite.exec('ALTER TABLE bookings DROP COLUMN ' + column);
  const response = await handleRequest(request('/api/bookings', { method: 'POST', data: booking({ utm_source: 'instagram', utm_content: 'ig-bio' }) }), f.env, f.ctx);
  assert.equal(response.status, 201);
  await f.drain();
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n, 1);
  await ownerSession(f);
  const inbox = await handleRequest(request('/api/admin/bookings', { owner: true }), f.env, f.ctx);
  assert.equal(inbox.status, 200);
  assert.equal((await inbox.json()).bookings[0].utmSource, null);
});

test('each specialty request saves the reviewed starting price, source and full notification details', async t => {
  const f = fixture(t);
  const sent = new Map();
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://formsubmit.co/ajax/info@bubblelaneautospa.com');
    const payload = JSON.parse(options.body);
    sent.set(payload.request_reference, payload);
    return Response.json({success:'true', message:'The form was submitted successfully.'});
  });
  await ownerSession(f);
  for (const [i, [service, estimate]] of Object.entries({
    'Ceramic Window Tint':'Starting at $549', 'One-Step Paint Correction':'Starting at $499',
    'Two-Step Paint Correction':'Starting at $999', 'Ceramic Coatings':'Quote required',
  }).entries()) {
    const data = booking({service, request_reference:'BL-SPECIALTY-TEST-0' + i, size:'999',
      notes:'Please review existing film or paint.', utm_source:'release-qa'});
    const send = payload => handleRequest(request('/api/bookings', {method:'POST', data:payload}), f.env, f.ctx);
    for (const coupon of ['BUBBLE10', 'BUBBLE20']) assert.equal((await send({...data, coupon})).status, 400);
    assert.equal((await send(data)).status, 201);
    await f.drain();
    const inbox = await (await handleRequest(request('/api/admin/bookings', {owner:true}), f.env, f.ctx)).json();
    const row = inbox.bookings.find(r => r.id === data.request_reference);
    const notice = sent.get(data.request_reference);
    assert.equal(row.menuEstimate, estimate);
    assert.equal(row.utmSource, 'release-qa');
    assert.equal(row.status, 'new');
    assert.equal(notice.menu_estimate, estimate);
    for (const key of ['name','service','vehicle','email','notes']) {
      assert.equal(row[key], data[key]);
      assert.equal(notice[key], data[key]);
    }
    assert.equal(notice.phone, row.phone);
    assert.ok(notice.preferred_time && notice.preferred_time === row.preferredTime);
    assert.equal(notice.appointment_status, 'Final pricing and appointment availability require confirmation.');
    assert.equal(row.quoteConfirmation, notice.appointment_status);
  }
});

test('Chicago same-day windows expire at their end, including flexible after closing', async () => {
  const date = '2026-12-11';
  const {availableWindows, validatePreferredDate} = bookingClient.exports;
  const beforeNoon = new Date('2026-12-11T17:59:00Z');
  const noon = new Date('2026-12-11T18:00:00Z');
  const closing = new Date('2026-12-11T23:30:00Z');
  assert.ok(availableWindows(date,beforeNoon).morning);
  assert.equal(availableWindows(date,noon).morning, undefined);
  assert.ok(availableWindows(date,noon).afternoon);
  assert.equal(validatePreferredDate(date,date,noon),'');
  assert.match(validatePreferredDate(date,date,closing), /closed for today/);
  assert.equal(validatePreferredDate('2026-12-12',date,closing),'');
  assert.ok(availableWindows('',closing).morning);
  assert.doesNotThrow(()=>validateBooking(booking({date}),date,undefined,'11:59'));
  assert.throws(()=>validateBooking(booking({date}),date,undefined,'12:00'), {code:'window-ended'});
  assert.throws(()=>validateBooking(booking({date,window:'flexible'}),date,undefined,'17:30'), {code:'window-ended'});
  assert.doesNotThrow(()=>validateBooking(booking({date:'2026-12-12'}),date,undefined,'17:30'));
});

test('an Express engine-cleaning request keeps its base wash and saves once on retry', async t => {
  const f = fixture(t);
  f.env.BOOKING_EMAIL_MODE = 'gmail_reconciliation';
  for (const [service,price] of [['Basic Express','39.98'],['Ultimate Express','49.98']]) {
    const ref = 'BL-QA-ENGINE-'+service.split(' ')[0].toUpperCase();
    const data = booking({request_reference:ref,name:'Preview QA',service,engine_addon:true,engine_notice:engineNotice.version});
    const send = () => handleRequest(request('/api/bookings',{method:'POST',data}),f.env,f.ctx);
    assert.equal(getQuote(service,'0','',true).display,'From $'+price);
    assert.equal((await send()).status,201);
    assert.equal((await send()).status,200);
    const rows = f.sqlite.prepare('SELECT service,menu_estimate,engine_acknowledgment FROM bookings WHERE id=?').all(ref);
    assert.equal(rows.length,1);
    assert.equal(rows[0].service,service);
    assert.ok(rows[0].menu_estimate.includes('$'+price));
    assert.equal(JSON.parse(rows[0].engine_acknowledgment).version,engineNotice.version);
  }
});

test('a saved morning request can be retried at noon while a new request gets the time error', async t => {
  t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-11T17:59:00Z')});
  const f = fixture(t);
  f.env.BOOKING_EMAIL_MODE = 'gmail_reconciliation';
  const data = booking({date:'2026-12-11',window:'morning'});
  const send = body => handleRequest(request('/api/bookings',{method:'POST',data:body}),f.env,f.ctx);
  assert.equal((await send(data)).status,201);
  t.mock.timers.setTime(new Date('2026-12-11T18:00:00Z').getTime());
  const retry = await send(data);
  assert.equal(retry.status,200);
  assert.equal((await retry.json()).reference,data.request_reference);
  const stale = await send({...data,request_reference:'BL-EXPIRED-DEC11'});
  assert.equal(stale.status,400);
  assert.equal((await stale.json()).code,'window-ended');
  assert.equal(f.sqlite.prepare('SELECT COUNT(*) AS n FROM bookings').get().n,1);
});
