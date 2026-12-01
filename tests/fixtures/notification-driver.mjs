import assert from 'node:assert/strict';

const providers = ['formsubmit.co', 'fcm.googleapis.com', 'api.openai.com'];
const calls = [];
let redirect = false;

export default {
  async fetch(request) {
    const host = new URL(request.url).hostname;
    calls.push(host);
    assert.ok(providers.includes(host), 'A request followed an unexpected provider redirect');
    await request.arrayBuffer();
    if (redirect) return new Response(null, {status: 307, headers: {Location: 'https://private.example/do-not-follow'}});
    if (host === 'formsubmit.co') return Response.json({success: true});
    if (host === 'fcm.googleapis.com') return new Response(null, {status: 201});
    const caption = {caption: 'Front seats and dashboard', alt: 'Vehicle seats and dashboard viewed through the open door.'};
    return Response.json({status: 'completed', output: [{type: 'message', content: [{type: 'output_text', text: JSON.stringify(caption)}]}]});
  },

  async test(controller, env) {
    for (const sql of env.MIGRATIONS) await env.DB.prepare(sql).run();
    const origin = 'https://bubblelaneautospa.com';
    const post = (path, data) => env.APP.fetch(origin + path, {
      method: 'POST', headers: {Origin: origin, 'Content-Type': 'application/json'}, body: JSON.stringify(data)
    });
    const book = reference => post('/booking', {
      request_reference: reference, name: 'Runtime fixture', phone: '3125550199', service: 'Not sure yet',
      size: '0', window: 'flexible', vehicle: 'Test vehicle', date: '', notes: 'Local runtime fixture only'
    });
    const describe = async image => {
      const form = new FormData();
      form.set('draft_id', crypto.randomUUID());
      form.set('image', new Blob([image], {type: 'image/jpeg'}), 'test.jpg');
      return env.APP.fetch(origin + '/describe', {method: 'POST', body: form});
    };

    assert.deepEqual(await (await book('BL-RUNTIME-ACCEPTED')).json(), {status: 201, email: 'accepted'});
    assert.equal((await (await post('/push', env.SUBSCRIPTION)).json()).ok, true);
    assert.equal((await describe(env.FRONT)).status, 200);
    assert.deepEqual(calls, providers);

    redirect = true;
    assert.deepEqual(await (await book('BL-RUNTIME-REDIRECT')).json(), {status: 201, email: 'failed'});
    const push = await (await post('/push', env.SUBSCRIPTION)).json();
    assert.equal(push.ok, false);
    assert.equal(push.status, 307);
    assert.equal(push.expired, false);
    assert.equal((await describe(env.REAR)).status, 502);
    assert.deepEqual(calls, [...providers, ...providers]);
  }
};
