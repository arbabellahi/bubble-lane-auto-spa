import ownerHTML from "../site/admin/owner.html?raw";
import notFoundHTML from "../site/404.html?raw";
import { publicPages } from "./public-pages.ts";
import { renderPublicCatalog } from "./public-catalog.ts";
import {laneResponse,setLane} from "./lane-status.ts";
import {giftCatalog,giftMarkup} from "./gold-gift.ts";
import {expandPartials} from "./partials.ts";
import {washIndexResponse} from "./wash-index.ts";
import { readBusiness } from "./business.ts";
import { ApiError, SIGN_IN, checkCSRF, csrfToken, json, readJSON, requireOwner, requireStaff, sha256, type Env } from "./security.ts";
import { ownerOperation } from "./operations.ts";
import { MAX_IMAGE_BYTES, MAX_PHOTOS, listPhotos, publicPhotos, reorderPhotos, servePhoto, updatePhoto, uploadPhoto, uploadPhotoVariants } from "./photos.ts";
import { chicagoDay, confirmEmailReceipt, createBooking, listBookings, recordPublicEvent, rateLimit, sendPushToOwner, updateBooking } from "./bookings.ts";
import { isPushConfigured, normalizePushSubscription } from "./push.ts";
import { describePhoto, isPhotoDescriptionConfigured } from "./photo-descriptions.ts";

// Only these public service pages use a friendly, extension-free URL.
const PUBLIC_SERVICE_PAGES = new Set([
  "/express-wash", "/inside-out-car-wash", "/auto-detailing",
  "/window-tint", "/engine-wash",
  "/memberships", "/dealers", "/headlight-restoration",
]);

const ADMIN_HEADERS = {
  "Content-Type":"text/html; charset=utf-8",
  "Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"strict-origin-when-cross-origin",
  "X-Robots-Tag":"noindex, nofollow",
  "Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'self' https://chatgpt.com",
};
function loginPage(status: number) {
  const denied = status === 403;
  const body = '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow"><title>Owner sign in | Bubble Lane</title>' +
    '<script src="/assets/canonical-domain.js"></script>' +
    '<meta name="theme-color" content="#0a1330"><meta name="apple-mobile-web-app-capable" content="yes">' +
    '<link rel="manifest" href="/admin/manifest.webmanifest"><link rel="apple-touch-icon" href="/assets/staff-icon-192.png">' +
    '<link rel="icon" href="/assets/favicon.svg"><link rel="stylesheet" href="/assets/owner-dashboard.css"></head>' +
    '<body><main class="owner-signin" style="max-width:520px;margin:10vh auto;padding:28px">' +
    '<a href="/"><img src="/assets/bubble-lane-logo.jpeg" width="80" height="80" alt="Bubble Lane Auto Spa"></a>' +
    '<p>PRIVATE DASHBOARD</p><h1>' + (denied ? "Dashboard access required" : "Bubble Lane staff sign-in") + '</h1>' +
    '<p>' + (denied ? "Use a ChatGPT account the owner has authorized for this screen." : "Use your authorized ChatGPT account to open the dashboard.") + '</p>' +
    '<p><a class="button" target="_top" href="' + (denied ? "/signout-with-chatgpt?return_to=%2Fadmin%2F" : SIGN_IN) + '">' +
    (denied ? "Sign out and switch account" : "Sign in with ChatGPT") + '</a></p><p><a href="/">Back to the website</a></p></main></body></html>';
  return new Response(body, {status,headers:ADMIN_HEADERS});
}
async function renderPage(request:Request,env:Env,template:string,status=200) {
  const current=request.method==="HEAD"?null:await readBusiness(env);
  const catalog=current?giftCatalog(current.config,chicagoDay()):null;
  const output=current&&catalog?renderPublicCatalog(giftMarkup(expandPartials(template),catalog),catalog,new URL(request.url).pathname,current.revision):null;
  return new Response(output, {status,headers:{
    "Content-Type":"text/html; charset=utf-8",
    "Cache-Control":"no-store",
    "Content-Security-Policy":"script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'",
    "Permissions-Policy":"camera=(), microphone=(), geolocation=()",
    "X-Content-Type-Options":"nosniff",
    "Referrer-Policy":"strict-origin-when-cross-origin",
    ...(status===404||status===410?{"X-Robots-Tag":"noindex, follow"}:{}),
  }});
}
async function assets(request: Request, env: Env, pathname?: string) {
  const url = new URL(request.url);
  if (pathname) url.pathname = pathname;
  const response = await env.ASSETS.fetch(new Request(url, request));
  // Keep missing scripts, images and other resources as resource failures. A
  // missing document gets useful navigation without turning its 404 into a 200.
  if (response.status === 404 && !url.pathname.startsWith("/assets/") &&
      (!/\.[^/]+$/.test(url.pathname) || /\.html$/i.test(url.pathname))) {
    return await renderPage(request,env,notFoundHTML,404);
  }
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (url.pathname.endsWith(".html")) {
    headers.append("Content-Security-Policy", "script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'");
    headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  }
  if (/\.(?:js|css|html|webmanifest)$/.test(url.pathname)) headers.set("Cache-Control", "no-cache");
  if (url.pathname === "/admin/sw.js") {
    headers.set("Content-Type", "text/javascript; charset=utf-8");
    headers.set("Service-Worker-Allowed", "/admin/");
  }
  if (url.pathname.startsWith("/admin/")) headers.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(response.body, {status:response.status,statusText:response.statusText,headers});
}
async function ownerPushRegistrations(env: Env, ownerId: string) {
  const rows = (await env.DB.prepare("SELECT subscription FROM push_subscriptions WHERE owner_id = ?")
    .bind(ownerId).all<{subscription:string}>()).results;
  const counts = {total:rows.length,apple:0,google:0,mozilla:0,microsoft:0,unavailable:0};
  for (const row of rows) {
    try {
      const subscription = normalizePushSubscription(JSON.parse(row.subscription));
      const host = new URL(subscription.endpoint).hostname;
      if (host.endsWith(".push.apple.com")) counts.apple++;
      else if (host === "fcm.googleapis.com") counts.google++;
      else if (host === "updates.push.services.mozilla.com") counts.mozilla++;
      else if (host.endsWith(".notify.windows.com")) counts.microsoft++;
    } catch { counts.unavailable++; }
  }
  // Provider families do not identify a phone model or prove delivery. Return
  // only counts to the authenticated owner, never endpoints or subscription keys.
  return counts;
}
export async function handleRequest(request: Request, env: Env, ctx: {waitUntil(promise:Promise<unknown>):void}) {
  const url = new URL(request.url), path = url.pathname;
  if (["GET","HEAD"].includes(request.method) && (url.hostname === "www.bubblelaneautospa.com" || url.hostname === "bubblelaneautospa.com" && url.protocol !== "https:")) {
    url.protocol = "https:"; url.hostname = "bubblelaneautospa.com"; url.port = "";
    return Response.redirect(url.href, 301);
  }
  try {
    if (path === "/api/wash-index" && request.method === "GET") return washIndexResponse();
    if (path === "/api/lane-status" && request.method === "GET") return laneResponse(env);
    if (path === "/api/hero-photos" && request.method === "GET") return await publicPhotos(env);
    if (path === "/api/bookings" && request.method === "POST") return await createBooking(request, env, ctx);
    if (path === "/api/events" && request.method === "POST") return await recordPublicEvent(request, env);
    if (path.startsWith("/media/") && ["GET","HEAD"].includes(request.method)) {
      return await servePhoto(request, path.slice(7), env);
    }
    // Installation metadata and the SW carry no customer data and must remain accessible before login.
    if ((path === "/admin/sw.js" || path === "/admin/manifest.webmanifest") && ["GET","HEAD"].includes(request.method)) {
      return await assets(request, env);
    }
    if (path === "/admin") return Response.redirect(url.origin + "/admin/" + url.search + url.hash, 308);
    if (path === "/admin/" || path === "/admin/photos") {
      if (!["GET","HEAD"].includes(request.method)) throw new ApiError(405, "This method is not supported.");
      try { if (path === "/admin/photos") await requireOwner(request, env); else await requireStaff(request, env); }
      catch (error) { if (error instanceof ApiError && [401,403].includes(error.status)) return loginPage(error.status); throw error; }
      return new Response(request.method === "HEAD" ? null : ownerHTML, {headers:ADMIN_HEADERS});
    }
    if (path.startsWith("/api/admin/")) {
      const owner = await requireStaff(request, env);
      if (!["GET","HEAD"].includes(request.method)) await checkCSRF(request, owner.id, env);
      if (path === "/api/admin/lane-status") {
        if(request.method==="GET") return laneResponse(env,true);
        if(request.method==="PUT") return setLane(request,env,owner.id);
        throw new ApiError(405,"This method is not supported.");
      }
      if (path === "/api/admin/session" && request.method === "GET" && owner.role !== "owner") return json({
        owner:false, role:owner.role, displayName:owner.displayName, csrfToken:await csrfToken(owner.id, env),
      });
      if (path === "/api/admin/session" && request.method === "GET") return json({
        owner:true, role:owner.role, displayName:owner.displayName, csrfToken:await csrfToken(owner.id, env),
        notifications:{configured:isPushConfigured(env),publicKey:env.VAPID_PUBLIC_KEY || "",
          registrations:await ownerPushRegistrations(env,owner.id)},
        descriptions:{configured:isPhotoDescriptionConfigured(env)},
        limits:{maxPhotos:MAX_PHOTOS,maxUploadBytes:MAX_IMAGE_BYTES},
      });
      if (owner.role === "owner" || owner.role === "manager") {
        // Only the owner's own dashboard (a same-origin request) runs the one-time request cleanup.
        const site = request.headers.get("Sec-Fetch-Site");
        if (path === "/api/admin/bookings" && request.method === "GET") return await listBookings(env, url, owner.role === "owner" && (!site || site === "same-origin"));
        const booking = /^\/api\/admin\/bookings\/(BL-[A-Z0-9-]{8,61})$/.exec(path);
        if (booking && request.method === "PATCH") return await updateBooking(request, booking[1], env);
      }
      if (owner.role !== "owner") throw new ApiError(403, "This screen requires owner access.");
      const operation = await ownerOperation(path,request,env,owner.id);
      if (operation) return operation;
      if (path === "/api/admin/photos") {
        if (request.method === "GET") return await listPhotos(env);
        if (request.method === "POST") return await uploadPhoto(request, env);
      }
      if (path === "/api/admin/photos/reorder" && request.method === "POST") return await reorderPhotos(request, env);
      if (path === "/api/admin/photos/describe" && request.method === "POST") return await describePhoto(request, env, owner.id);
      const variants = /^\/api\/admin\/photos\/([A-Za-z0-9-]{8,80})\/variants$/.exec(path);
      if (variants && request.method === "POST") return await uploadPhotoVariants(request, variants[1], env);
      const photo = /^\/api\/admin\/photos\/([A-Za-z0-9-]{8,80})$/.exec(path);
      if (photo && ["PATCH","DELETE"].includes(request.method)) return await updatePhoto(request, photo[1], env);
      const receipt = /^\/api\/admin\/bookings\/(BL-[A-Z0-9-]{8,61})\/email-receipt$/.exec(path);
      if (receipt && request.method === "POST") return await confirmEmailReceipt(receipt[1], env);
      if (path === "/api/admin/push/subscribe" && request.method === "POST") {
        if (!isPushConfigured(env)) throw new ApiError(503, "Phone alerts are being configured.");
        const data = await readJSON(request);
        let subscription;
        try { subscription = normalizePushSubscription(data.subscription); }
        catch { throw new ApiError(400, "This device could not register. Try enabling notifications again."); }
        const id = await sha256(subscription.endpoint);
        const exists = await env.DB.prepare("SELECT id FROM push_subscriptions WHERE id = ? AND owner_id = ?").bind(id,owner.id).first();
        const count = await env.DB.prepare("SELECT COUNT(*) AS count FROM push_subscriptions WHERE owner_id = ?").bind(owner.id).first<{count:number}>();
        if (!exists && (count?.count || 0) >= 8) throw new ApiError(400, "Alerts are enabled on 8 devices. Disable an old device first.");
        await env.DB.prepare(
          "INSERT INTO push_subscriptions (id, owner_id, subscription, created_at) VALUES (?, ?, ?, ?) " +
          "ON CONFLICT(id) DO UPDATE SET subscription = excluded.subscription WHERE owner_id = excluded.owner_id")
          .bind(id,owner.id,JSON.stringify(subscription),new Date().toISOString()).run();
        return json({success:true,registrations:await ownerPushRegistrations(env,owner.id)});
      }
      if (path === "/api/admin/push/unsubscribe" && request.method === "POST") {
        const data = await readJSON(request);
        if (typeof data.endpoint !== "string" || data.endpoint.length > 4096) throw new ApiError(400, "Reload the notification settings.");
        await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ? AND owner_id = ?").bind(await sha256(data.endpoint),owner.id).run();
        return json({success:true,registrations:await ownerPushRegistrations(env,owner.id)});
      }
      if (path === "/api/admin/push/test" && request.method === "POST") {
        await rateLimit(env,"push-test:" + owner.id,2,60);
        const result = await sendPushToOwner(env,"test",undefined,owner.id);
        if (!result.devices) throw new ApiError(400, "Enable alerts on this device first.");
        if (!result.accepted) throw new ApiError(502, "The test alert was not accepted. Disable and re-enable alerts on your device, then try again.");
        return json({success:true,sent:result.accepted,failed:result.failed,
          registrations:await ownerPushRegistrations(env,owner.id),
          message:"Push provider accepted the test. Check the intended device; receipt is not yet confirmed."});
      }
      throw new ApiError(404, "This owner action was not found.");
    }
    if (path.startsWith("/api/") || path.startsWith("/admin/")) throw new ApiError(404, "Page not found.");
    if (!["GET","HEAD"].includes(request.method)) throw new ApiError(405, "This method is not supported.");
    if (path === "/404.html") return await renderPage(request,env,notFoundHTML,404);
    let canonicalPath = path;
    if (path === "/index.html") canonicalPath = "/";
    if (path === "/privacy.html" || path === "/privacy/" || path === "/privacy/index.html") canonicalPath = "/privacy";
    const servicePath = path.replace(/\/index\.html$/, "").replace(/\/$/, "");
    if (servicePath === "/ceramic-coating") {
      url.pathname = "/auto-detailing/";
      url.hash = "ceramic-coatings";
      return Response.redirect(url.href, 301);
    }
    if (servicePath === "/paint-protection-film" || servicePath === "/remote-starters") return await renderPage(request,env,notFoundHTML,410);
    if (PUBLIC_SERVICE_PAGES.has(servicePath)) canonicalPath = servicePath + "/";
    if (canonicalPath !== path) { url.pathname = canonicalPath; return Response.redirect(url.href,301); }
    if (Object.hasOwn(publicPages,path)) return await renderPage(request,env,publicPages[path]);
    return await assets(request,env);
  } catch (error) {
    const status = error instanceof ApiError ? error.status : 503;
    if (!(error instanceof ApiError)) console.error("Site request could not finish.", path.startsWith("/api/") ? "api" : "page");
    return json({error:error instanceof ApiError ? error.message : "This service is temporarily unavailable. Please try again or call (224) 323-6938.",
      ...(error instanceof ApiError && error.code ? {code:error.code} : {}),
      ...(status === 401 ? {signInUrl:SIGN_IN} : {})},status);
  }
}
