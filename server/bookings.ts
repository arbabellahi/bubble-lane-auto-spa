import { isSpecialty, specialtyEstimate, quoteConfirmation } from "./specialties.ts";
import { ApiError, json, privateHash, readJSON, sameOrigin, sha256, textField, type Env } from "./security.ts";
import { isPushConfigured, sendOwnerPush, type OwnerPushSubscription } from "./push.ts";
import {laneTime} from "./lane-status.ts";
import {engineNotice} from "./engine-notice.ts";
import {giftCatalog,GOLD_GIFT} from "./gold-gift.ts";
import { initialBusiness, readBusiness, hoursForDate, timeWindow, type BusinessConfig } from "./business.ts";

function kindFor(service:string) {
  if (service === "Premium Hand Wash") return "bundle";
  if (service.endsWith(" Monthly")) return "monthly";
  if (service.endsWith(" Express")) return "express";
  if (["Silver","Gold","Diamond"].includes(service)) return "full";
  if (service==="Full Detail") return "detail";
  if (service==="Hand Wash") return "quote";
  if (service.includes("Headlight")) return "headlights";
  return service==="Not sure yet" ? "help" : "inquiry";
}
const SIZES: Record<string, string> = {"0":"Sedan","499":"SUV / crossover","999":"3-row / pickup / van"};
const WINDOWS = ["flexible","morning","afternoon","late"];
const owns = (object: object, key: string) => Object.prototype.hasOwnProperty.call(object, key);
const money = (cents: number) => "$" + (cents / 100).toFixed(2);
export function chicagoDay(now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {timeZone:"America/Chicago",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(now);
  const get = (type: string) => parts.find(p => p.type === type)?.value;
  return get("year") + "-" + get("month") + "-" + get("day");
}
export function validateBooking(data: Record<string, unknown>, today = chicagoDay(), config:BusinessConfig=initialBusiness, currentTime?:string) {
  if (textField(data, "honey", 1000)) throw new ApiError(400, "Please use the booking form to send your request.");
  const id = textField(data, "request_reference", 64, 11);
  if (!/^BL-[A-Z0-9-]{8,61}$/.test(id)) throw new ApiError(400, "Reload the page to start a new request.");
  const name = textField(data, "name", 100, 2);
  const phone = textField(data, "phone", 40, 7);
  const digits = phone.replace(/\D/g, "");
  if (digits.length < 7 || digits.length > 20) throw new ApiError(400, "Enter a valid phone number.");
  const email = textField(data, "email", 254);
  if (email && (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || /[\r\n]/.test(email))) throw new ApiError(400, "Enter a valid email address.");
  const service = textField(data, "service", 80, 1);
  if(service===GOLD_GIFT) config=giftCatalog(config,today);
  const size = textField(data, "size", 3, 1);
  const window = textField(data, "window", 12, 1);
  if (service === "Engine Wash") throw new ApiError(400,"Engine-bay cleaning is an add-on. Reopen the engine-wash page, choose a wash and review the notice.");
  if (service === "Spray-on Ceramic Finish" || !owns(config.services, service) || !config.services[service].enabled || !owns(SIZES, size) || !WINDOWS.includes(window)) throw new ApiError(400, "Choose an available service, vehicle size and time window from the form.");
  const isDealer = service === "Dealer / fleet care";
  const vehicle = service===GOLD_GIFT ? "Gift recipient vehicle" : textField(data, "vehicle", 160, isDealer ? 0 : 2) || "Business fleet";
  const date = textField(data, "date", 10);
  if (date) {
    const parsed = new Date(date + "T12:00:00Z");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date || date < today) {
      throw new ApiError(400, "Choose today or a future date.");
    }
    if (!hoursForDate(config,date)) throw new ApiError(400, "The spa is closed on that date. Choose another day.");
    const latest = new Date(today + "T12:00:00Z"); latest.setUTCFullYear(latest.getUTCFullYear() + 1);
    if (parsed > latest) throw new ApiError(400, "Choose a date within the next year.");
  }
  const timeToday = date === today ? currentTime : undefined;
  const selectedWindow=timeWindow(config,date,window,timeToday);
  if (!selectedWindow && timeToday && timeWindow(config,date,window)) {
    throw new ApiError(400, "That time window has ended. Choose a remaining window or a future open date.", "window-ended");
  }
  if(!selectedWindow) throw new ApiError(400,"Choose a time during opening hours.");
  const definition = {...config.services[service],kind:kindFor(service),plan: /^(Basic|Ultimate) Monthly$/.test(service) ? "exterior" : service.endsWith(" Monthly") ? "inside-out" : null};
  if (data.ceramic_addon !== undefined && data.ceramic_addon !== false) {
    throw new ApiError(400, "The ceramic offer has changed. Refresh the menu and select an available wash.");
  }
  if (data.engine_addon !== undefined && typeof data.engine_addon !== "boolean") throw new ApiError(400,"Choose a valid engine-bay add-on.");
  const hasEngine = data.engine_addon === true;
  const engine = config.services["Engine Wash"];
  if (hasEngine && (!["full","express","detail","quote","bundle"].includes(definition.kind) || !engine?.enabled || engine.price===null)) {
    throw new ApiError(400,"Choose an available wash for engine-bay cleaning.");
  }
  if (hasEngine && data.engine_notice !== engineNotice.version) throw new ApiError(400,"Read and acknowledge the engine-bay notice before sending this request.");
  const sizeFee=size==="499"?config.extras.suv:size==="999"?config.extras.large:0;
  const price = definition.price === null ? null : definition.price + (definition.kind === "full" ? sizeFee : 0);
  const largerMonthly = definition.plan === "inside-out" && size !== "0";
  const startingPrice = ["detail","inquiry","quote"].includes(definition.kind) || largerMonthly;
  let menuEstimate = price === null
    ? definition.kind === "quote" ? "Quote needed" : service === "Monthly passes" ? "Choose a monthly plan" :
      service === "Dealer / fleet care" ? "Business care inquiry" : definition.kind === "help" ? "We’ll help you choose" : "Appointment care inquiry"
    : (startingPrice ? "From " : "") + money(price) + (definition.kind === "monthly" ? "/month" : "");
  if (isSpecialty(service)) menuEstimate = specialtyEstimate(price);
  if (definition.kind === "bundle") menuEstimate += " total";
  let washAmount = price;
  if(service===GOLD_GIFT) menuEstimate="Gift inquiry · price confirmed by the spa";
  let notes = textField(data, "notes", 2000);
  if (definition.kind === "headlights") menuEstimate += " for both headlights";
  if (isDealer) {
    const fields: Array<[string, string, number]> = [
      ["business_name", "Business", 160], ["vehicle_volume", "Vehicle volume", 120],
      ["services_needed", "Services needed", 500], ["schedule", "Preferred schedule", 300],
    ];
    const details = fields.map(([key, label, max]) => {
      if (data[key] !== undefined && typeof data[key] !== "string") throw new ApiError(400, "Please check the " + key.replace(/_/g, " ") + " field.");
      const value = textField(data, key, max);
      return value ? label + ": " + value : "";
    }).filter(Boolean).join("\n");
    if (details) notes = "Dealer / fleet inquiry\n" + details + (notes ? "\n\nCustomer notes: " + notes : "");
  }
  if (data.coupon !== undefined && typeof data.coupon !== "string") throw new ApiError(400, "Enter a valid coupon code.");
  const coupon = textField(data, "coupon", 40).toUpperCase();
  if (coupon) {
    if(Object.hasOwn(config.offers,coupon) && !config.offers[coupon].enabled) throw new ApiError(400,"That offer is unavailable. Remove the code to continue.");
    if (!["BUBBLE20", "BUBBLE10"].includes(coupon)) {
      throw new ApiError(400, "That coupon code is not recognized. Choose one offer: BUBBLE20 for your first membership month or BUBBLE10 for your first wash or detail visit. Offers cannot be combined.");
    }
    if (coupon === "BUBBLE20" && (definition.kind !== "monthly" || price === null)) {
      throw new ApiError(400, "BUBBLE20 applies only to the first month of a Basic, Ultimate, Silver, Gold or Diamond monthly plan. For an eligible first wash or detail visit, use BUBBLE10; otherwise remove the code.");
    }
    if (coupon !== "BUBBLE20" && (price === null || !["express", "full", "detail"].includes(definition.kind))) {
      throw new ApiError(400, coupon + " applies only to single-visit Basic Express, Ultimate Express, Silver, Gold, Diamond or Full Detail. For a new monthly membership, use BUBBLE20; otherwise remove the code.");
    }
    // Calculate from server prices. Only single-visit full-service washes have size supplements.
    const regularPrice = price!;
    const percent=config.offers[coupon].percent;
    const discount = Math.round(regularPrice * percent / 100);
    const discountedPrice = regularPrice - discount;
    washAmount = discountedPrice;
    let offerNote: string;
    if (coupon === "BUBBLE20") {
      menuEstimate = (largerMonthly ? "From " : "") + money(discountedPrice) + " first month with BUBBLE20; then " +
        (largerMonthly ? "from " : "") + money(regularPrice) + "/month";
      offerNote = "BUBBLE20 new-member first-month "+percent+"% offer — regular " + (largerMonthly ? "sedan base " : "") +
        "monthly rate " + money(regularPrice) + "; first-month savings " + money(discount) +
        (largerMonthly ? " on the sedan base rate" : "") + "; first-month estimate " +
        (largerMonthly ? "from " : "") + money(discountedPrice) + ". After the first month, the regular " +
        (largerMonthly ? "sedan base " : "") + "rate is " + money(regularPrice) +
        "/month. Staff confirms new-member eligibility and plan details at the spa. Excludes add-ons and single-visit services.";
    } else {
      const prefix = startingPrice ? "from " : "";
      menuEstimate = (startingPrice ? "From " : "") + money(discountedPrice) + " with " + coupon +
        " (regular " + prefix + money(regularPrice) + "; save " + money(discount) + ")";
      offerNote = "BUBBLE10 first-visit wash or detail "+percent+"% offer — regular " + prefix + money(regularPrice) + "; discount " + money(discount) +
        "; estimated total " + prefix + money(discountedPrice) +
        ". Includes the applicable full-service vehicle-size supplement; excludes add-ons, Hand Wash, Premium Hand Wash, other appointment care, monthly plans and dealer / fleet care. " +
        "Staff confirms first-visit eligibility at check-in at the spa." +
        (definition.kind === "detail" ? " Full Detail is a starting price; staff confirms final detail scope and price before work begins." : "");
    }
    offerNote += " Offers cannot be combined. Google reviews and photos are optional and are never required for a discount.";
    notes = notes ? notes + "\n\n" + offerNote : offerNote;
  }
  if (hasEngine) {
    const extra = engine.price!;
    const wash = washAmount === null ? "Wash by quote" : (startingPrice ? "Wash from " : "Wash ") + money(washAmount);
    const breakdown = wash + (coupon ? " with " + coupon : "") +
      " + engine-bay cleaning from " + money(engine.price!);
    menuEstimate = washAmount === null ? breakdown : (startingPrice || hasEngine ? "From " : "") + money(washAmount + extra) + " (" + breakdown + ")";
    notes = [notes, "Requested add-on: " + breakdown + ".",hasEngine ? "Engine-bay notice acknowledged ("+engineNotice.version+"). Inspect vehicle and obtain final approval before work." : ""].filter(Boolean).join("\n\n");
  }
  if (definition.kind === "monthly") {
    const planNote = "Membership plan: " + service + " — " + (definition.plan === "exterior"
      ? "Exterior unlimited washes, maximum one wash per day."
      : "Inside & Out, 4 visits per billing month, maximum one visit per day; unused visits do not roll over. Printed rates are for sedans.") +
      (largerMonthly ? " The larger-vehicle monthly rate and any first-month offer total are confirmed at spa sign-up before activation; no single-visit size supplement has been added." : "") +
      " One vehicle per membership. Once activated at the spa, the membership auto-renews monthly until canceled. " +
      "Membership activation and payment take place at the spa. This website submits a request only; it does not enroll members or start automatic billing.";
    notes = notes ? notes + "\n\n" + planNote : planNote;
  }
  return {id,name,phone,email,service,vehicle,vehicleSize:service===GOLD_GIFT ? "Confirmed by the spa" : isDealer ? "Fleet vehicles" : SIZES[size],preferredDate:date,
    preferredTime:selectedWindow + " (Chicago time)",menuEstimate,notes};
}
type Booking = ReturnType<typeof validateBooking>;
// Where the visitor came from: four campaign labels and the HOST of the referring
// site, sent by the browser (site/assets/visit-source.js). Every value is checked
// again here and is kept only if it is a short lowercase label. A bad or missing
// value is dropped and never blocks a request. Not part of the booking
// fingerprint, the owner email or the push alert.
const SOURCE_FIELDS = [
  ["utm_source","utmSource"],["utm_medium","utmMedium"],["utm_campaign","utmCampaign"],["utm_content","utmContent"],
] as const;
const SOURCE_LABEL = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
const SOURCE_HOST = /^[a-z0-9](?:[a-z0-9.-]{0,98}[a-z0-9])?$/;
export type BookingSource = {utmSource:string|null; utmMedium:string|null; utmCampaign:string|null; utmContent:string|null; referrerHost:string|null};
export function validateSource(data: Record<string, unknown>): BookingSource {
  const pick = (key: string, pattern: RegExp) => {
    const value = data[key];
    if (typeof value !== "string") return null;
    const text = value.trim().toLowerCase();
    return pattern.test(text) ? text : null;
  };
  const source = {referrerHost:pick("referrer_host", SOURCE_HOST)} as BookingSource;
  for (const [key, property] of SOURCE_FIELDS) source[property] = pick(key, SOURCE_LABEL);
  return source;
}
type BookingRow = {
  id:string; created_at:string; status:string; name:string; phone:string; email:string; service:string;
  vehicle:string; vehicle_size:string; preferred_date:string; preferred_time:string; menu_estimate:string;
  notes:string; email_status:string; push_status:string; contacted_at:string|null; lost_reason:string|null;
  utm_source:string|null; utm_medium:string|null; utm_campaign:string|null; utm_content:string|null; referrer_host:string|null;
};
export async function rateLimit(env: Env, key: string, maximum: number, seconds: number) {
  const now = Math.floor(Date.now() / 1000);
  const bucket = Math.floor(now / seconds);
  const row = await env.DB.prepare(
    "INSERT INTO rate_limits (key, count, expires_at) VALUES (?, 1, ?) " +
    "ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count")
    .bind(key + ":" + bucket, (bucket + 1) * seconds).first<{count:number}>();
  if (!row || row.count > maximum) throw new ApiError(429, "Too many requests. Please wait a little or call (224) 323-6938.");
}
const METRIC_PAGES = new Set([
  "/", "/express-wash/", "/inside-out-car-wash/", "/auto-detailing/", "/memberships/",
  "/ceramic-coating/", "/window-tint/", "/engine-wash/", "/headlight-restoration/", "/dealers/", "/privacy/",
]);
function metricPage(value: unknown) {
  // Store a known page path only. Never persist query strings or customer input.
  const path = typeof value === "string" ? value.replace(/(?:index\.html)?\/?$/, "/") : "/";
  return METRIC_PAGES.has(path) ? path : "/";
}
async function incrementMetric(env: Env, event: string, page: string) {
  await env.DB.prepare(
    "INSERT INTO conversion_counts (day, event, page, count) VALUES (?, ?, ?, 1) " +
    "ON CONFLICT(day, event, page) DO UPDATE SET count = count + 1")
    .bind(chicagoDay(), event, page).run();
}
export async function recordPublicEvent(request: Request, env: Env) {
  sameOrigin(request);
  const data = await readJSON(request);
  if (data.event !== "call_click" && data.event !== "directions_click") throw new ApiError(400, "This event is not supported.");
  const client = request.headers.get("CF-Connecting-IP");
  await rateLimit(env, "events:" + await privateHash(client || "shared-network", env), 120, 60);
  await incrementMetric(env, data.event, metricPage(data.page));
  // These are intent counts, never proof that a phone call or visit happened.
  return json({success:true}, 202);
}
export async function createBooking(request: Request, env: Env, ctx: {waitUntil(promise: Promise<unknown>):void}) {
  sameOrigin(request);
  const data=await readJSON(request);
  const submissionHash=await sha256(JSON.stringify(Object.keys(data).sort().map(key=>[key,data[key]])));
  const existing=await env.DB.prepare("SELECT fingerprint,submission_hash FROM bookings WHERE id=?").bind(textField(data,"request_reference",64,11)).first<{fingerprint:string;submission_hash:string|null}>();
  if(existing?.submission_hash===submissionHash) return json({success:true,reference:data.request_reference,message:"Request saved. Our team will confirm your visit."});
  const current=await readBusiness(env);
  if(!existing && data.catalog_revision!==undefined && data.catalog_revision!==current.revision) throw new ApiError(409,"The menu or hours changed while the form was open. Reload to review the current options before requesting a time.");
  const now = laneTime(new Date());
  const booking = validateBooking(data,now.day,current.config,existing ? undefined : now.time);
  const source = validateSource(data);
  const fingerprint = await sha256(JSON.stringify(booking));
  // Pre-change requests were fingerprinted with the previous display hours.
  async function matchesStoredFingerprint(stored: string) {
    if (stored === fingerprint) return true;
    const previousWindow = data.window==="morning" ? "10am–12pm" : data.window==="late" ? "3pm–6pm" : null;
    return previousWindow !== null && stored === await sha256(JSON.stringify({
      ...booking, preferredTime:previousWindow + " (Chicago time)",
    }));
  }
  if (existing) {
    if (!await matchesStoredFingerprint(existing.fingerprint)) throw new ApiError(409, "This reference already belongs to another request. Reload the form.");
    return json({success:true,reference:booking.id,message:"Request saved. Our team will confirm your visit."});
  }
  const client = request.headers.get("CF-Connecting-IP");
  await rateLimit(env, "booking:" + await privateHash(client || "shared-network", env), client ? 5 : 30, 3600);
  const saved = [booking.id, fingerprint, new Date().toISOString(), booking.name, booking.phone, booking.email,
    booking.service, booking.vehicle, booking.vehicleSize, booking.preferredDate, booking.preferredTime, booking.menuEstimate, booking.notes,
    env.BOOKING_EMAIL_MODE === "gmail_reconciliation" ? "queued_gmail" : "pending", submissionHash, data.engine_addon===true ? JSON.stringify(engineNotice) : null];
  const insert = (withSource: boolean) => env.DB.prepare(
    "INSERT OR IGNORE INTO bookings (id, fingerprint, created_at, status, name, phone, email, service, vehicle, vehicle_size, preferred_date, preferred_time, menu_estimate, notes, email_status, push_status, submission_hash, engine_acknowledgment" +
    (withSource ? ", utm_source, utm_medium, utm_campaign, utm_content, referrer_host" : "") + ") " +
    "VALUES (?, ?, ?, 'new', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?" + (withSource ? ", ?, ?, ?, ?, ?" : "") + ")")
    .bind(...saved, ...(withSource ? [source.utmSource, source.utmMedium, source.utmCampaign, source.utmContent, source.referrerHost] : [])).run();
  let result;
  try { result = await insert(true); }
  catch (error) {
    // If this version goes live before migration 0007 is applied, save the request
    // without its source instead of losing the customer. Any other failure is real.
    if (!/utm_source|referrer_host|no column/i.test(error instanceof Error ? error.message : String(error))) throw error;
    result = await insert(false);
  }
  if (!result.meta.changes) {
    const concurrent = await env.DB.prepare("SELECT fingerprint FROM bookings WHERE id = ?").bind(booking.id).first<{fingerprint:string}>();
    if (!concurrent || !await matchesStoredFingerprint(concurrent.fingerprint)) throw new ApiError(409, "This reference already belongs to another request. Reload the form.");
  } else {
    // Only a newly persisted request counts. Safe retries and rejected forms do not.
    ctx.waitUntil(incrementMetric(env, "request_success", "/").catch(() => {
      console.error("Request measurement could not finish.");
    }));
    ctx.waitUntil(notifyBooking(booking, env).catch(() => {
      // The durable booking remains visible even if an external notification fails.
      console.error("Booking notification task could not finish.");
    }));
    ctx.waitUntil(env.DB.prepare("DELETE FROM rate_limits WHERE expires_at < ?")
      .bind(Math.floor(Date.now() / 1000) - 3600).run().catch(() => undefined));
  }
  return json({success:true,reference:booking.id,message:"Request saved. Our team will confirm your visit."}, 201);
}
type NotificationFailureReason = "unconfigured" | "invalid-subscription" | "invalid-message" | "encryption-error" |
  "subscription-expired" | "push-service-rejected" | "network-error" | "timeout" | "invalid-response" |
  "http-rejected" | "rate-limited" | "activation-required" | "provider-rejected" | "processing-error";
function notificationFailure(channel: "email" | "push", reason: NotificationFailureReason, status: number | null) {
  // Fixed codes only: never log provider bodies, endpoints, keys or customer data.
  console.warn("Owner notification failed", JSON.stringify({channel, reason, status}));
}
async function sendEmailBackup(booking: Booking) {
  const controller = new AbortController(), timeout = setTimeout(() => controller.abort(), 10000);
  try {
    const payload = {
      _subject:"Booking request " + booking.id + " — " + booking.service,
      _template:"table", _url:"https://bubblelaneautospa.com/",
      request_reference:booking.id, name:booking.name, phone:booking.phone,
      ...(booking.email ? {email:booking.email} : {}),
      service:booking.service, vehicle:booking.vehicle, vehicle_size:booking.vehicleSize,
      preferred_date:booking.preferredDate || "Flexible", preferred_time:booking.preferredTime,
      menu_estimate:booking.menuEstimate, notes:booking.notes || "None",
      appointment_status:isSpecialty(booking.service) ? quoteConfirmation : "Request only — Bubble Lane confirms your visit and service details.",
      owner_dashboard:"https://bubblelaneautospa.com/admin/#bookings",
    };
    const response = await fetch("https://formsubmit.co/ajax/info@bubblelaneautospa.com", {
      method:"POST", headers:{"Content-Type":"application/json","Accept":"application/json",
        "Referer":"https://bubblelaneautospa.com/","Origin":"https://bubblelaneautospa.com"},
      // Workers rejects redirect:"error" before sending. Manual preserves the
      // no-redirect policy: every non-2xx response below, including 3xx, fails.
      body:JSON.stringify(payload), signal:controller.signal, redirect:"manual",
    });
    if (response.status === 429) {
      // A rate limit can arrive as HTML rather than JSON. Persist the fixed
      // reason without storing the provider body or scheduling another send.
      try { await response.body?.cancel(); } catch { /* Status determines this outcome. */ }
      notificationFailure("email", "rate-limited", 429);
      return "rate_limited";
    }
    let data: {success?:boolean|string;message?:string};
    try { data = await response.json() as typeof data; }
    catch {
      notificationFailure("email", response.ok ? "invalid-response" : "http-rejected", response.status);
      return "failed";
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      notificationFailure("email", response.ok ? "invalid-response" : "http-rejected", response.status);
      return "failed";
    }
    const activationRequired = /activat|verif(?:y|ication)/i.test(String(data.message || ""));
    if (response.ok && (data.success === true || data.success === "true") &&
        !activationRequired) return "accepted";
    notificationFailure("email", !response.ok ? "http-rejected" : activationRequired ? "activation-required" : "provider-rejected", response.status);
    return response.ok && activationRequired ? "activation_required" : "failed";
  } catch {
    notificationFailure("email", controller.signal.aborted ? "timeout" : "network-error", null);
    return "failed";
  } finally { clearTimeout(timeout); }
}
export async function sendPushToOwner(env: Env, kind: "booking"|"test", bookingId?: string, ownerId?: string) {
  if (!isPushConfigured(env)) return {accepted:0,failed:0,configured:false,devices:0};
  const query = ownerId
    ? env.DB.prepare("SELECT id, subscription FROM push_subscriptions WHERE owner_id = ?").bind(ownerId)
    : env.DB.prepare("SELECT p.id, p.subscription FROM push_subscriptions p JOIN owner o ON p.owner_id = o.user_id");
  const rows = (await query.all<{id:string;subscription:string}>()).results;
  let accepted = 0, failed = 0;
  await Promise.all(rows.map(async row => {
    try {
      const subscription = JSON.parse(row.subscription) as OwnerPushSubscription;
      const result = await sendOwnerPush(subscription, env, {kind,bookingId});
      if (result.ok) accepted++;
      else {
        failed++;
        notificationFailure("push", result.error || "push-service-rejected", result.status);
      }
      if (result.expired) await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?").bind(row.id).run();
    } catch {
      failed++;
      notificationFailure("push", "processing-error", null);
    }
  }));
  return {accepted,failed,configured:true,devices:rows.length};
}
async function notifyBooking(booking: Booking, env: Env) {
  await Promise.all([
    (async () => {
      if (env.BOOKING_EMAIL_MODE === "gmail_reconciliation") return;
      const state = await sendEmailBackup(booking);
      await env.DB.prepare("UPDATE bookings SET email_status = ? WHERE id = ? AND email_status = 'pending'").bind(state, booking.id).run();
    })(),
    (async () => {
      const result = await sendPushToOwner(env, "booking", booking.id);
      // One accepted browser must not hide a failure on another device. Neither
      // state is a delivery receipt; only the device can confirm the alert arrived.
      const status = result.accepted && result.failed ? "partial" : result.accepted ? "accepted" : result.failed ? "failed" : "not_enabled";
      await env.DB.prepare("UPDATE bookings SET push_status = ? WHERE id = ?").bind(status, booking.id).run();
    })(),
  ]);
}
// One-time cleanup the owner asked for on 2026-12-09: requests received before this release are removed
// so the dashboard starts clean. It runs the first time the owner opens the dashboard after the release.
// The cutoff had already passed when the release was built (a test checks this), so a request made
// after the release is never removed, however late the dashboard is first opened. Requests from the
// two hours before that first load are kept too, because the hourly Gmail check may not have sent
// their alert yet. It only runs in the three days after the cutoff. One transaction stores a marker
// with the count and removes the rows; the marker makes it run once, and only the run that stored it
// may delete.
export const OLD_REQUESTS_CUTOFF = "2026-12-09T21:28:00.000Z";
export const OLD_REQUESTS_MARKER = "requests_cleared_2026_12_09";
const RECENT_REQUESTS_KEPT_MS = 2 * 60 * 60 * 1000;
// After this window the cleanup never runs, so a database restored from a backup is not cleared again.
const OLD_REQUESTS_WINDOW_MS = 3 * 24 * 60 * 60 * 1000;
const clearedDatabases = new WeakSet<object>();
async function clearOldRequests(env: Env) {
  if (clearedDatabases.has(env.DB) || Date.now() > Date.parse(OLD_REQUESTS_CUTOFF) + OLD_REQUESTS_WINDOW_MS) return;
  if (!await env.DB.prepare("SELECT 1 AS done FROM settings WHERE key = ?").bind(OLD_REQUESTS_MARKER).first()) {
    const now = Date.now(), run = crypto.randomUUID();
    const before = new Date(Math.min(Date.parse(OLD_REQUESTS_CUTOFF), now - RECENT_REQUESTS_KEPT_MS)).toISOString();
    const [, removed] = await env.DB.batch([
      env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) SELECT ?, json_object('cutoff', ?, 'before', ?, 'at', ?, 'run', ?, " +
        "'removed', (SELECT COUNT(*) FROM bookings WHERE created_at < ?))")
        .bind(OLD_REQUESTS_MARKER, OLD_REQUESTS_CUTOFF, before, new Date(now).toISOString(), run, before),
      env.DB.prepare("DELETE FROM bookings WHERE created_at < ? AND (SELECT json_extract(value, '$.run') FROM settings WHERE key = ?) = ?")
        .bind(before, OLD_REQUESTS_MARKER, run),
    ]);
    if (removed?.meta?.changes) console.log("Old requests cleared:", removed.meta.changes);
  }
  clearedDatabases.add(env.DB);
}
export async function listBookings(env: Env, url: URL, clearOld = false) {
  const at = url.searchParams.get("before"), id = url.searchParams.get("id");
  if ((at !== null || id !== null) && (!at || !id || at.length > 40 || !Number.isFinite(Date.parse(at)) || !/^BL-[A-Z0-9-]{8,61}$/.test(id))) {
    throw new ApiError(400, "Invalid booking page.");
  }
  if (clearOld) {
    // The dashboard still loads if the cleanup cannot finish; the next load tries again.
    try { await clearOldRequests(env); }
    catch (error) { console.error("Old requests could not be cleared yet:", error instanceof Error ? error.message : "unknown error"); }
  }
  const order = " ORDER BY created_at DESC, id DESC LIMIT 201";
  const query = at && id ? env.DB.prepare("SELECT * FROM bookings WHERE (created_at, id) < (?, ?)" + order).bind(at, id)
    : env.DB.prepare("SELECT * FROM bookings" + order);
  const page = (await query.all<BookingRow>()).results;
  const rows = page.slice(0, 200);
  const last = rows.at(-1);
  const nextCursor = page.length > rows.length && last ? {before:last.created_at, id:last.id} : null;
  const counts = await env.DB.prepare("SELECT COUNT(*) AS count FROM bookings WHERE status = 'new'").first<{count:number}>();
  return json({bookings:rows.map(row => ({
    id:row.id,createdAt:row.created_at,status:stage(row.status),contactedAt:row.contacted_at,lostReason:row.lost_reason,name:row.name,phone:row.phone,email:row.email,
    service:row.service,vehicle:row.vehicle,vehicleSize:row.vehicle_size,preferredDate:row.preferred_date,
    preferredTime:row.preferred_time,menuEstimate:row.menu_estimate,notes:row.notes,
    ...(isSpecialty(row.service) ? {quoteConfirmation} : {}),
    // Null for requests saved before source tracking, and for visits that arrived with no source.
    utmSource:row.utm_source ?? null,utmMedium:row.utm_medium ?? null,utmCampaign:row.utm_campaign ?? null,
    utmContent:row.utm_content ?? null,referrerHost:row.referrer_host ?? null,
    emailReceiptConfirmed:row.email_status === "owner_confirmed",
    notificationStatus:
      (row.email_status === "queued_gmail" ? "Queued for the hourly business Gmail check. Inbox receipt has not been verified here." :
        row.email_status === "owner_confirmed" ? "Inbox receipt confirmed by the owner" :
        row.email_status === "accepted" ? "Email provider accepted — inbox receipt not confirmed" :
        row.email_status === "rate_limited" ? "Email rate-limited by provider (429) — request is saved" :
        row.email_status === "activation_required" ? "Email activation required — check your business inbox and spam folder" :
        row.email_status === "failed" ? "Email needs attention" : "Email pending") +
      " · " + (row.push_status === "accepted" ? "Push provider accepted — device receipt not confirmed" :
        row.push_status === "partial" ? "Push accepted for some devices; another device failed — check your intended device" : row.push_status === "failed" ? "Push alert needs attention" :
        row.push_status === "not_enabled" ? "Push alerts not enabled" : "Push alert pending"),
  })),nextCursor,counts:{new:counts?.count || 0}});
}
export async function confirmEmailReceipt(id: string, env: Env) {
  const result = await env.DB.prepare("UPDATE bookings SET email_status = 'owner_confirmed' WHERE id = ?").bind(id).run();
  if (!result.meta.changes) throw new ApiError(404, "This request was not found.");
  return json({success:true});
}
export async function updateBooking(request: Request, id: string, env: Env) {
  const data = await readJSON(request);
  const next=stage(String(data.status));
  if (!["new","contacted","booked","done","lost"].includes(next)) throw new ApiError(400, "Choose a valid booking status.");
  const reason=next==="lost"?textField(data,"lostReason",240,1):null;
  const row=await env.DB.prepare("SELECT status FROM bookings WHERE id=?").bind(id).first<{status:string}>();
  if(!row) throw new ApiError(404,"This request was not found.");
  if(data.expectedStatus!==undefined && stage(String(data.expectedStatus))!==stage(row.status)) throw new ApiError(409,"Another person updated this request. Refresh your inbox.");
  const firstContact=next==="contacted"?new Date().toISOString():null;
  const result = await env.DB.prepare("UPDATE bookings SET status=?, lost_reason=?, contacted_at=COALESCE(contacted_at,?) WHERE id=? AND status=?").bind(next,reason,firstContact,id,row.status).run();
  if(!result.meta.changes) throw new ApiError(409,"Another person updated this request. Refresh your inbox.");
  return json({success:true});
}
function stage(value:string) {
  return ({confirmed:"booked",completed:"done",cancelled:"lost"} as Record<string,string>)[value] || value;
}
