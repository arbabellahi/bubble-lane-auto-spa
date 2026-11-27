import assert from 'node:assert/strict';
import { readFileSync,readdirSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { sha256 } from '../server/security.ts';
const rawHook=registerHooks({resolve(s,c,n){return s.endsWith('?raw')?{url:new URL(s,c.parentURL).href,shortCircuit:true}:n(s,c);},load(u,c,n){if(!u.endsWith('?raw'))return n(u,c);const f=new URL(u);f.search='';return {format:'module',source:`export default ${JSON.stringify(readFileSync(f,'utf8'))}`,shortCircuit:true};}});
const {handleRequest}=await import('../server/app.ts');rawHook.deregister();
const ORIGIN='https://bubblelaneautospa.com';
const migrationRoot=new URL('../drizzle/',import.meta.url);
function fixture(t){
 const db=new DatabaseSync(':memory:');
 db.exec(readdirSync(migrationRoot).filter(n=>n.endsWith('.sql')).sort().map(n=>readFileSync(new URL(n,migrationRoot),'utf8')).join('\n'));t.after(()=>db.close());
 function statement(sql,args=[]){return {bind(...a){return statement(sql,a);},async first(column){const r=db.prepare(sql).get(...args);return r?(column?r[column]:{...r}):null;},async all(){return {results:db.prepare(sql).all(...args).map(r=>({...r}))};},async run(){return {meta:{changes:Number(db.prepare(sql).run(...args).changes)}};}}}
 const objects=new Map();
 const env={DB:{prepare:statement,async batch(items){return Promise.all(items.map(s=>s.run()));}},BUCKET:{async get(k){const b=objects.get(k);return b?{body:b.slice(),size:b.length,httpEtag:'"'+await sha256(b)+'"',async arrayBuffer(){return b.slice().buffer;}}:null;},async put(k,b){objects.set(k,new Uint8Array(b));},async delete(k){objects.delete(k);}},ASSETS:{fetch:async r=>new Response(new URL(r.url).pathname)},ADMIN_OWNER_EMAIL:'owner@example.test',SESSION_SIGNING_KEY:'local-test-only-key-do-not-use-in-production-12345'};
 const ctx={waitUntil(){throw new Error('Unexpected background action');}};
 t.mock.method(globalThis,'fetch',async()=>{throw new Error('No external network allowed in media tests');});
 const call=(path,{method='GET',owner=false,csrf,data,body,headers={}}={})=>{const h=new Headers(headers);if(owner){h.set('oai-authenticated-user-id','fixture-owner');h.set('oai-authenticated-user-email','owner@example.test');}if(method!=='GET'&&method!=='HEAD')h.set('Origin',ORIGIN);if(csrf)h.set('X-CSRF-Token',csrf);if(data){h.set('Content-Type','application/json');body=JSON.stringify(data);}return handleRequest(new Request(ORIGIN+path,{method,headers:h,body}),env,ctx);};
 return {db,env,ctx,objects,call};
}
const image=edge=>readFileSync(new URL(`./fixtures/photo-${edge}.jpg`,import.meta.url));
async function prepare(f){const csrf=(await (await f.call('/api/admin/session',{owner:true})).json()).csrfToken;const form=new FormData();form.append('image',new Blob([image(1600)],{type:'image/jpeg'}),'photo.jpg');form.append('caption','A real gallery caption');const r=await f.call('/api/admin/photos',{method:'POST',owner:true,csrf,body:form});assert.equal(r.status,201);return {csrf,photo:(await r.json()).photo};}
async function variants(overrides={}){const form=new FormData();form.append('source_fingerprint',overrides.source||await sha256(image(1600)));for(const edge of [480,960,1600])form.append('size_'+edge,new Blob([image(overrides.badSize&&edge===480?960:edge)],{type:'image/jpeg'}),'photo.jpg');return form;}

test('responsive sizes are authorized, source-bound, compressed, and use DB-gated conditional caching',async t=>{
 const f=fixture(t),{csrf,photo}=await prepare(f),path='/api/admin/photos/'+photo.id+'/variants';
 assert.equal((await f.call(path,{method:'POST',body:await variants()})).status,401);
 assert.equal((await f.call(path,{method:'POST',owner:true,body:await variants()})).status,403);
 assert.equal((await f.call(path,{method:'POST',owner:true,csrf,body:await variants({source:'0'.repeat(64)})})).status,409);
 assert.equal((await f.call(path,{method:'POST',owner:true,csrf,body:await variants({badSize:true})})).status,400);
 assert.equal(f.objects.size,1,'Rejected variants do not write objects');
 const optimized=await f.call(path,{method:'POST',owner:true,csrf,body:await variants()});assert.equal(optimized.status,200);
 const data=await optimized.json();assert.equal(data.photo.optimized,true);assert.deepEqual(data.photo.sources.map(s=>s.width),[480,960,1600]);assert.equal(f.objects.size,4);
 const catalog=await (await f.call('/api/hero-photos')).json();assert.equal(catalog.photos.find(p=>p.id===photo.id).sources.length,3);
 const url=data.photo.sources[0].url,first=await f.call(url);assert.equal(first.status,200);assert.equal(Number(first.headers.get('content-length')),image(480).length);assert.match(first.headers.get('cache-control'),/private.*no-cache.*must-revalidate/);const etag=first.headers.get('etag');
 assert.equal((await f.call(url,{headers:{'If-None-Match':etag}})).status,304);
 assert.equal((await f.call('/api/admin/photos/'+photo.id,{method:'PATCH',owner:true,csrf,data:{published:false}})).status,200);
 assert.equal((await f.call(url,{headers:{'If-None-Match':etag}})).status,404,'Unpublishing beats a previously cached ETag');
 const hidden=await f.call(url,{owner:true,headers:{'If-None-Match':etag}});assert.equal(hidden.status,200);assert.equal(hidden.headers.get('cache-control'),'private, no-store');
 assert.equal((await f.call('/api/admin/photos/'+photo.id,{method:'DELETE',owner:true,csrf})).status,200);
 assert.equal(f.objects.size,0);assert.equal(f.db.prepare("SELECT count(*) AS n FROM settings WHERE key LIKE 'photo_variants:%'").get().n,0);
 assert.equal((await f.call(url,{owner:true})).status,404);
});
test('repeating an accepted derivative batch safely reuses files without affecting originals',async t=>{
 const f=fixture(t),{csrf,photo}=await prepare(f),path='/api/admin/photos/'+photo.id+'/variants';
 await f.call(path,{method:'POST',owner:true,csrf,body:await variants()});
 const retry=await f.call(path,{method:'POST',owner:true,csrf,body:await variants()});assert.equal((await retry.json()).reused,true);assert.equal(f.objects.size,4);
 const original=await f.call('/media/'+photo.id);assert.deepEqual(new Uint8Array(await original.arrayBuffer()),new Uint8Array(image(1600)));
});
test('public canonical routes agree with the sitemap and preserve query parameters',async t=>{
 const f=fixture(t);
 for(const [from,to] of [['/privacy.html','/privacy'],['/privacy/','/privacy'],['/privacy/index.html','/privacy'],['/index.html','/'],['/express-wash','/express-wash/'],['/inside-out-car-wash/index.html','/inside-out-car-wash/']]){
 const r=await f.call(from+'?source=menu');assert.equal(r.status,308);assert.equal(r.headers.get('location'),ORIGIN+to+'?source=menu');
 }
 for(const path of ['/privacy','/express-wash/','/inside-out-car-wash/'])assert.equal((await f.call(path)).status,200);
 assert.equal(await (await f.call('/privacy')).text(),'/privacy.html','The canonical path serves the existing HTML asset');
 const privacy=readFileSync(new URL('../site/privacy.html',import.meta.url),'utf8');
 assert.match(privacy,/<link rel="canonical" href="https:\/\/bubblelaneautospa\.com\/privacy">/);
 assert.match(privacy,/<meta property="og:url" content="https:\/\/bubblelaneautospa\.com\/privacy">/);
 assert.ok(readFileSync(new URL('../site/sitemap.xml',import.meta.url),'utf8').includes('<loc>https://bubblelaneautospa.com/privacy</loc>'));
 const www=await handleRequest(new Request('http://www.bubblelaneautospa.com/express-wash/?x=1'),f.env,f.ctx);assert.equal(www.headers.get('location'),'https://bubblelaneautospa.com/express-wash/?x=1');
 const local=await handleRequest(new Request('http://127.0.0.1:4173/'),f.env,f.ctx);assert.equal(local.status,200);
 const platform=await handleRequest(new Request('https://bubble-lane-auto-spa.browneucalyptus8.chatgpt.site/admin/'),f.env,f.ctx);assert.equal(platform.status,401,'Do not redirect signed-in owner paths to another host');
});
