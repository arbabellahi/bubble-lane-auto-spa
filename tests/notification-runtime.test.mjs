import assert from 'node:assert/strict';
import {createECDH, randomBytes} from 'node:crypto';
import {readFileSync, readdirSync} from 'node:fs';
import test from 'node:test';
import {build} from 'esbuild';
import {Miniflare} from 'miniflare';

// Real workerd Request/fetch validation, real production functions, synthetic
// credentials and intercepted provider responses. No request reaches the internet.
test('Worker notification and caption transports work while refusing provider redirects', async t => {
  const compiled = await build({
    stdin:{resolveDir:process.cwd(),sourcefile:'notification-runtime-fixture.ts',contents:`
      import {createBooking} from './server/bookings.ts';
      import {sendOwnerPush} from './server/push.ts';
      import {describePhoto} from './server/photo-descriptions.ts';
      export default {async fetch(request,env) {
        const path=new URL(request.url).pathname;
        if(path==='/booking') {
          const pending=[];
          const response=await createBooking(request,env,{waitUntil(p){pending.push(p)}});
          await Promise.all(pending);
          const result=await response.json();
          const row=await env.DB.prepare('SELECT email_status FROM bookings WHERE id = ?').bind(result.reference).first();
          return Response.json({status:response.status,email:row.email_status});
        }
        if(path==='/push') return Response.json(await sendOwnerPush(await request.json(),env,{kind:'test'}));
        try {return await describePhoto(request,env,'test-owner');}
        catch(error){return Response.json({status:error.status},{status:error.status||500});}
      }};
    `},
    bundle:true,format:'esm',platform:'browser',target:'es2022',write:false,logLevel:'silent',
  });
  const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
  const receiver=createECDH('prime256v1');receiver.generateKeys();
  const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/TEST-NOT-A-SUBSCRIBER',expirationTime:null,
    keys:{p256dh:receiver.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}};
  let redirectProviders=false;
  const outbound=[];
  const mf=new Miniflare({modules:true,script:compiled.outputFiles[0].text,compatibilityDate:'2026-05-15',cf:false,
    d1Databases:['DB'],bindings:{
      SESSION_SIGNING_KEY:'runtime-fixture-signing-key-not-production-123456789',
      OPENAI_API_KEY:'runtime-fixture-openai-key-not-production',
      VAPID_PUBLIC_KEY:Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url'),
      VAPID_PRIVATE_KEY:(await crypto.subtle.exportKey('jwk',vapid.privateKey)).d,
    },
    outboundService:async request=>{
      const host=new URL(request.url).hostname;
      outbound.push(host);
      assert.ok(['formsubmit.co','fcm.googleapis.com','api.openai.com'].includes(host),'Never follow a provider redirect to another host');
      await request.arrayBuffer();
      if(redirectProviders)return Response.json({success:true},{status:307,headers:{Location:'https://private.example/do-not-follow'}});
      if(host==='formsubmit.co')return Response.json({success:true});
      if(host==='fcm.googleapis.com')return new Response(null,{status:201});
      return Response.json({status:'completed',output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({caption:'Front seats and dashboard',alt:'Vehicle seats and dashboard viewed through the open door.'})}]}]});
    },
  });
  t.after(()=>mf.dispose());
  const db=await mf.getD1Database('DB');
  for(const name of readdirSync(new URL('../drizzle/',import.meta.url)).filter(name=>name.endsWith('.sql')).sort()) {
    const statements=readFileSync(new URL('../drizzle/'+name,import.meta.url),'utf8').split('--> statement-breakpoint').filter(sql=>sql.trim());
    for(const sql of statements)await db.prepare(sql.trim()).run();
  }
  const submit=reference=>mf.dispatchFetch('https://bubblelaneautospa.com/booking',{method:'POST',headers:{Origin:'https://bubblelaneautospa.com','Content-Type':'application/json'},body:JSON.stringify({request_reference:reference,name:'Runtime fixture',phone:'3125550199',service:'Not sure yet',size:'0',window:'flexible',vehicle:'Test vehicle',date:'',notes:'Local runtime fixture only'})});
  const push=()=>mf.dispatchFetch('https://bubblelaneautospa.com/push',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(subscription)});
  const describe=async name=>{
    const form=new FormData();form.set('draft_id',crypto.randomUUID());
    form.set('image',new Blob([readFileSync(new URL('../site/assets/'+name,import.meta.url))],{type:'image/jpeg'}),'test.jpg');
    // Encode the multipart body before crossing Node/Miniflare's FormData realms.
    const encoded=new Request('https://bubblelaneautospa.com/describe',{method:'POST',body:form});
    return mf.dispatchFetch(encoded.url,{method:'POST',headers:Object.fromEntries(encoded.headers),body:await encoded.arrayBuffer()});
  };
  assert.deepEqual(await (await submit('BL-RUNTIME-ACCEPTED')).json(),{status:201,email:'accepted'});
  assert.equal((await (await push()).json()).ok,true);
  assert.equal((await describe('front-after.jpg')).status,200);
  assert.deepEqual(outbound,['formsubmit.co','fcm.googleapis.com','api.openai.com']);
  redirectProviders=true;
  assert.deepEqual(await (await submit('BL-RUNTIME-REDIRECT')).json(),{status:201,email:'failed'});
  const pushRedirect=await (await push()).json();
  assert.equal(pushRedirect.ok,false);assert.equal(pushRedirect.status,307);assert.equal(pushRedirect.expired,false);
  assert.equal((await describe('rear-after.jpg')).status,502);
  assert.deepEqual(outbound,['formsubmit.co','fcm.googleapis.com','api.openai.com','formsubmit.co','fcm.googleapis.com','api.openai.com']);
});
