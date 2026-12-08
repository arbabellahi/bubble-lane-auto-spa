import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import test from 'node:test';

const rawHook = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.endsWith('?raw')) return {url:new URL(specifier,context.parentURL).href,shortCircuit:true};
    return nextResolve(specifier,context);
  },
  load(url, context, nextLoad) {
    if (url.endsWith('?raw')) {
      const file = new URL(url); file.search = '';
      return {format:'module',source:`export default ${JSON.stringify(readFileSync(file,'utf8'))}`,shortCircuit:true};
    }
    return nextLoad(url,context);
  },
});
const {handleRequest} = await import('../server/app.ts');
rawHook.deregister();

const origin = 'https://bubblelaneautospa.com';
const existingPaths = new Set(['/index.html','/privacy.html','/inside-out-car-wash/index.html','/404.html']);
function fixture() {
  const paths = [];
  const env = {DB:{prepare:()=>({first:async()=>null})},ASSETS:{fetch:async request => {
    const path = new URL(request.url).pathname;
    paths.push(path);
    return new Response(request.method === 'HEAD' ? null : existingPaths.has(path) ? '<h1>Existing page</h1>' : 'resource not found',{
      status:existingPaths.has(path) ? 200 : 404,
      headers:{'Content-Type':existingPaths.has(path) ? 'text/html; charset=utf-8' : 'text/plain'},
    });
  }}};
  const run = (path, options) => handleRequest(new Request(new URL(path,origin),options),env,{waitUntil(){throw new Error('Routing must not dispatch background actions');}});
  return {run,paths};
}

test('missing public documents return a useful branded body with a real 404 status',async () => {
  const {run} = fixture();
  for (const path of ['/missing-visit-page','/missing-visit-page/','/missing-visit-page.html']) {
    const response = await run(path);
    assert.equal(response.status,404);
    assert.match(response.headers.get('Content-Type'),/^text\/html/);
    assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
    const html = await response.text();
    assert.match(html,/<h1[^>]*>That page isn’t here\.<\/h1>/);
    assert.match(html,/bubble-lane-wordmark-v2\.webp/);
    for (const link of ['href="/"','href="/#prices"','href="tel:+12243236938"','https://www.google.com/maps/dir/']) assert.ok(html.includes(link));
    assert.doesNotMatch(html,/canonical" href="https:\/\/bubblelaneautospa.com\/"/);
  }
});

test('missing page HEAD and the direct error-template URL retain 404 without a body on HEAD',async () => {
  const {run} = fixture();
  for (const path of ['/missing-visit-page','/404.html']) {
    const response = await run(path,{method:'HEAD'});
    assert.equal(response.status,404);
    assert.match(response.headers.get('Content-Type'),/^text\/html/);
    assert.equal(await response.text(),'');
  }
  const template = await run('/404.html');
  assert.equal(template.status,404);
  assert.match(await template.text(),/Page not found/);
});

test('missing resources stay resource failures and API errors stay JSON',async () => {
  const {run} = fixture();
  for (const path of ['/assets/missing.js','/assets/missing.css','/assets/missing-image.webp','/assets/missing-path','/missing-document.pdf','/robots-missing.txt']) {
    const response = await run(path);
    assert.equal(response.status,404);
    assert.equal(response.headers.get('Content-Type'),'text/plain');
    assert.equal(await response.text(),'resource not found');
  }
  const api = await run('/api/not-a-real-route');
  assert.equal(api.status,404);
  assert.match(api.headers.get('Content-Type'),/^application\/json/);
  assert.deepEqual(await api.json(),{error:'Page not found.'});
});

test('service and privacy canonical redirects preserve query parameters',async () => {
  const {run,paths} = fixture();
  for (const [path,target] of [
    ['/inside-out-car-wash','/inside-out-car-wash/'],
    ['/inside-out-car-wash/index.html','/inside-out-car-wash/'],
    ['/privacy.html','/privacy'],['/privacy/','/privacy'],['/privacy/index.html','/privacy'],
    ['/index.html','/'],
  ]) {
    const response = await run(path+'?service=Gold&coupon=BUBBLE10');
    assert.equal(response.status,301);
    assert.equal(response.headers.get('Location'),origin+target+'?service=Gold&coupon=BUBBLE10');
  }
  assert.equal(paths.length,0,'Redirects do not fetch assets');
  for (const path of ['/','/privacy','/inside-out-car-wash/']) assert.equal((await run(path)).status,200);
  assert.deepEqual(paths,[],'Public HTML is rendered from the current catalog');
});

test('retired specialty routes return 410 and noindex including historical URL variants',async()=>{
  const {run}=fixture();
  for(const page of ['/remote-starters','/paint-protection-film']) {
    for (const suffix of ['','/','/index.html']) {
      const response=await run(page+suffix);
      assert.equal(response.status,410);
      assert.match(response.headers.get('X-Robots-Tag'),/noindex/);
    }
  }
});

test('preferred-domain redirects preserve the complete requested path and query when the host reaches the Worker',async () => {
  const {run,paths} = fixture();
  for (const incoming of ['http://bubblelaneautospa.com','http://www.bubblelaneautospa.com','https://www.bubblelaneautospa.com']) {
    for (const method of ['GET','HEAD']) {
      const response = await run(incoming+'/inside-out-car-wash/?service=Gold&coupon=BUBBLE10',{method});
      assert.equal(response.status,301);
      assert.equal(response.headers.get('Location'),origin+'/inside-out-car-wash/?service=Gold&coupon=BUBBLE10');
    }
  }
  assert.equal(paths.length,0);
  const normalized = await run('https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site/',{headers:{'X-Forwarded-Host':'www.bubblelaneautospa.com','X-Forwarded-Proto':'http'}});
  assert.equal(normalized.status,200,'Untrusted forwarding headers cannot choose a redirect');
});

test('ceramic coating links lead to the professional coating inquiry and preserve the source',async()=>{
  const {run}=fixture();
  for(const path of ['/ceramic-coating','/ceramic-coating/','/ceramic-coating/index.html']){
    const res=await run(path+'?utm_source=sign');
    assert.equal(res.status,301);
    assert.equal(res.headers.get('Location'),origin+'/auto-detailing/?utm_source=sign#ceramic-coatings');
  }
});
