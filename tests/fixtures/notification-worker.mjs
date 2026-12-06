import {createBooking} from '../../server/bookings.ts';
import {sendOwnerPush} from '../../server/push.ts';
import {describePhoto} from '../../server/photo-descriptions.ts';

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    if (path === '/booking') {
      const pending = [];
      const response = await createBooking(request, env, {waitUntil(task) { pending.push(task); }});
      await Promise.all(pending);
      const {reference} = await response.json();
      const row = await env.DB.prepare('SELECT email_status FROM bookings WHERE id = ?').bind(reference).first();
      return Response.json({status: response.status, email: row.email_status});
    }
    if (path === '/push') {
      return Response.json(await sendOwnerPush(await request.json(), env, {kind: 'test'}));
    }
    try {
      return await describePhoto(request, env, 'test-owner');
    } catch (error) {
      return Response.json({status: error.status}, {status: error.status || 500});
    }
  }
};
